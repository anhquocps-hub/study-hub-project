import crypto from 'node:crypto';
import { Prisma, ResetTokenType, UserStatus, type User } from '@prisma/client';
import { prisma } from '../db/client.js';
import { TokenPayload, UserSummary } from '../types/auth.types.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../utils/errors.js';
import { LoginThrottle, throttleConfigFromEnv } from '../policies/login-throttle.js';
import { comparePassword, hashPassword } from '../utils/hash.js';
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { sendResetOtpEmail } from '../utils/mailer.js';
import { liftIfExpired } from './ban.service.js';

const formatVnDateTime = (date: Date) =>
  date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

export interface LoginDto {
  email: string;
  password: string;
}

export interface AuthResult {
  user: UserSummary;
  accessToken: string;
  refreshToken: string;
}

// Dummy hash chuẩn bcrypt dùng để ngăn tấn công Timing Attack / User Enumeration khi email không tồn tại
const DUMMY_HASH = '$2a$10$wN1g475fV9eM68KeqV892exh9c5oK20dsmxZkVY6X9X9u6lR9rL2q';
// Khoảng thời gian ân hạn (grace period) cho refresh token (15 giây) để xử lý đa tab refresh đồng thời
const REFRESH_GRACE_PERIOD_MS = 15_000;

// Serialize reset operations for one account, including concurrent requests.
async function lockResetAccount(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
}

const throttleConfig = throttleConfigFromEnv();
const LOCK_MINUTES = Math.round(throttleConfig.lockMs / 60_000);
/** Bộ đếm đăng nhập sai (BR-F01-11), dùng chung cho cả tiến trình. */
export const loginThrottle = new LoginThrottle(throttleConfig);
setInterval(() => loginThrottle.sweep(), 60_000).unref();

function lockedError(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return new TooManyRequestsError(
    `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút hoặc dùng "Quên mật khẩu".`,
    Math.ceil(ms / 1000),
  ).withCode("LOGIN_LOCKED");
}

/** BR-F01-09: số mã đặt lại mật khẩu gửi tối đa cho một tài khoản mỗi giờ. */
const MAX_RESET_OTPS_PER_HOUR = 5;
const HOUR_MS = 60 * 60_000;
/** BR-F01-12: số lần thử mã đặt lại mật khẩu, theo email + IP và theo IP. Đếm riêng với đăng nhập sai. */
const resetOtpThrottle = new LoginThrottle({ maxFails: 10, ipMaxFails: 30, windowMs: 15 * 60_000, lockMs: 15 * 60_000 });
setInterval(() => resetOtpThrottle.sweep(), 60_000).unref();

export class AuthService {
  /** Cấp access token và refresh token cho người vừa đăng nhập hoặc vừa đăng ký xong. */
  static async issueSession(user: Pick<User, 'id' | 'email' | 'role' | 'fullName'>, profileCompleted: boolean): Promise<AuthResult> {
    const payload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    // Lưu refresh token vào DB (thời hạn 7 ngày)
    await prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, profileCompleted },
      accessToken,
      refreshToken,
    };
  }

  static async login(dto: LoginDto, ip = 'unknown'): Promise<AuthResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    // BR-F01-11: đang bị khóa thì từ chối luôn, kể cả khi mật khẩu đúng (không cho dò tiếp).
    const lockedMs = loginThrottle.lockedFor(normalizedEmail, ip);
    if (lockedMs > 0) throw lockedError(lockedMs);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        profile: {
          select: { majorId: true },
        },
      },
    });

    // Luôn chạy comparePassword (dù user có tồn tại hay không) để tránh chênh lệch thời gian phản hồi (Timing difference)
    const hashToCompare = user ? user.passwordHash : DUMMY_HASH;
    const isMatch = await comparePassword(dto.password, hashToCompare);

    if (!user || !isMatch) {
      loginThrottle.recordFailure(normalizedEmail, ip);
      const lockedNow = loginThrottle.lockedFor(normalizedEmail, ip);
      if (lockedNow > 0) throw lockedError(lockedNow);
      const left = loginThrottle.remaining(normalizedEmail, ip);
      throw new UnauthorizedError(
        left <= 2
          ? `Email hoặc mật khẩu không chính xác. Còn ${left} lần thử trước khi bị tạm khóa ${LOCK_MINUTES} phút.`
          : 'Email hoặc mật khẩu không chính xác.',
      );
    }
    loginThrottle.recordSuccess(normalizedEmail, ip);

    // Chỉ kiểm tra status sau khi mật khẩu đã khớp đúng. Khóa tạm thời đã hết hạn thì được mở ở đây (BR-F12-16).
    const { status, bannedUntil } = await liftIfExpired(user);
    if (status === UserStatus.BANNED) {
      throw new ForbiddenError(
        bannedUntil
          ? `Tài khoản của bạn bị tạm khóa đến ${formatVnDateTime(bannedUntil)}.`
          : 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
      );
    }

    // profileCompleted: true khi đã có cả trường và ngành
    return AuthService.issueSession(user, Boolean(user.universityId && user.profile?.majorId));
  }

  static async refresh(rawRefreshToken: string): Promise<AuthResult> {
    const payload = verifyRefreshToken(rawRefreshToken);
    const hashed = hashToken(rawRefreshToken);

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashed },
      include: { user: { include: { profile: { select: { majorId: true } } } } },
    });

    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      throw new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }

    // Nếu token đã bị thu hồi trước đó
    if (tokenRecord.revokedAt !== null) {
      // Đăng xuất / đặt lại mật khẩu / khóa: thu hồi thật, không có ân hạn.
      if (tokenRecord.rotatedAt === null) {
        throw new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
      }
      const revokedElapsed = Date.now() - tokenRecord.rotatedAt.getTime();
      // Nếu thời gian thu hồi vượt quá khoảng ân hạn (grace period) -> Tấn công tái sử dụng (Token Reuse Attack)
      if (revokedElapsed > REFRESH_GRACE_PERIOD_MS) {
        await prisma.refreshToken.updateMany({
          where: { userId: payload.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedError('Phát hiện nghi vấn rò rỉ phiên. Vui lòng đăng nhập lại.');
      }
      // Nếu trong khoảng ân hạn (do nhiều tab trình duyệt refresh đồng thời), tiếp tục cấp token
    } else {
      // Thực hiện thu hồi atomic: chỉ update nếu revokedAt vẫn đang là null
      const rotatedAt = new Date();
      const updated = await prisma.refreshToken.updateMany({
        where: { id: tokenRecord.id, revokedAt: null },
        data: { revokedAt: rotatedAt, rotatedAt },
      });

      if (updated.count === 0) {
        // Có request khác vừa claim token này ngay trước tích tắc
        const reloaded = await prisma.refreshToken.findUnique({ where: { id: tokenRecord.id } });
        if (!reloaded?.rotatedAt || Date.now() - reloaded.rotatedAt.getTime() > REFRESH_GRACE_PERIOD_MS) {
          throw new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
        }
      }
    }

    const user = await liftIfExpired(tokenRecord.user);
    if (user.status === UserStatus.BANNED) {
      throw new ForbiddenError('Tài khoản của bạn đã bị khóa.');
    }

    const newPayload: TokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const newAccessToken = signAccessToken(newPayload);
    const newRefreshToken = signRefreshToken(newPayload);

    await prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(newRefreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const isProfileCompleted = Boolean(user.universityId && user.profile?.majorId);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        profileCompleted: isProfileCompleted,
      },
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  static async logout(rawRefreshToken?: string): Promise<void> {
    if (rawRefreshToken) {
      const hashed = hashToken(rawRefreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashed, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  static async getMe(userId: string): Promise<UserSummary> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: { select: { majorId: true } } },
    });

    if (!user) {
      throw new NotFoundError('Không tìm thấy thông tin người dùng.');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      profileCompleted: Boolean(user.universityId && user.profile?.majorId),
    };
  }

  static async forgotPassword(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    const response = { message: 'Nếu email tồn tại trong hệ thống, mã OTP đặt lại mật khẩu đã được gửi.' };
    if (!user) return response;

    const delivery = await prisma.$transaction(async (tx) => {
      await lockResetAccount(tx, user.id);
      const now = new Date();
      const sent = await tx.passwordResetToken.findMany({
        where: {
          userId: user.id, type: ResetTokenType.OTP,
          createdAt: { gt: new Date(now.getTime() - HOUR_MS) },
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      // Không báo lỗi khi hết lượt: câu trả lời khác đi sẽ lộ email này có tài khoản.
      if (sent.length >= MAX_RESET_OTPS_PER_HOUR) return null;
      if (sent.length > 0 && now.getTime() - sent[0].createdAt.getTime() < 60_000) return null;

      const id = crypto.randomUUID();
      const otp = crypto.randomInt(100000, 1000000).toString();
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, type: ResetTokenType.OTP, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: {
          id, userId: user.id, type: ResetTokenType.OTP,
          tokenHash: hashToken(`otp:${id}:${otp}`),
          expiresAt: new Date(now.getTime() + 5 * 60_000),
        },
      });
      return { id, otp };
    });

    if (delivery) {
      try {
        await sendResetOtpEmail(user.email, delivery.otp);
      } catch {
        console.error('Không gửi được email OTP. Kiểm tra dịch vụ SMTP.');
        await prisma.passwordResetToken.deleteMany({ where: { id: delivery.id } });
      }
    }
    return response;
  }

  static async verifyResetOtp(email: string, otp: string, ip = 'unknown'): Promise<{ resetToken: string }> {
    const invalidOtp = 'Mã OTP không hợp lệ hoặc đã hết hạn.';
    const lockedMs = resetOtpThrottle.lockedFor(email, ip);
    if (lockedMs > 0) {
      throw new TooManyRequestsError(
        `Bạn đã thử quá nhiều mã. Vui lòng thử lại sau ${Math.ceil(lockedMs / 60_000)} phút.`,
        Math.ceil(lockedMs / 1000),
      ).withCode('OTP_LOCKED');
    }
    // Đếm trước khi kiểm tra mã, để nhiều request gửi cùng lúc không vượt giới hạn; mã đúng thì xóa bộ đếm email + IP.
    // Email không có tài khoản cũng bị đếm như thường, nên không lộ email nào tồn tại.
    resetOtpThrottle.recordFailure(email, ip);

    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) throw new BadRequestError(invalidOtp);

    const resetToken = await prisma.$transaction(async (tx) => {
      await lockResetAccount(tx, user.id);
      const now = new Date();
      const record = await tx.passwordResetToken.findFirst({
        where: {
          userId: user.id, type: ResetTokenType.OTP, usedAt: null,
          expiresAt: { gt: now }, attempts: { lt: 5 },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!record) return null;

      const input = Buffer.from(hashToken(`otp:${record.id}:${otp}`), 'hex');
      const stored = Buffer.from(record.tokenHash, 'hex');
      if (stored.length !== input.length || !crypto.timingSafeEqual(stored, input)) {
        const attempts = record.attempts + 1;
        await tx.passwordResetToken.update({
          where: { id: record.id }, data: { attempts, usedAt: attempts >= 5 ? now : null },
        });
        return null; // Commit the failed attempt before reporting the error.
      }
      await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: now } });
      const token = crypto.randomBytes(32).toString('hex');
      await tx.passwordResetToken.create({
        data: {
          userId: user.id, type: ResetTokenType.RESET,
          tokenHash: hashToken(`reset:${token}`),
          expiresAt: new Date(now.getTime() + 10 * 60_000),
        },
      });
      return token;
    });

    if (!resetToken) throw new BadRequestError(invalidOtp);
    resetOtpThrottle.recordSuccess(email, ip);
    return { resetToken };
  }

  static async resetPassword(token: string, newPassword: string): Promise<void> {
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      throw new BadRequestError('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    const now = new Date();
    const tokenHash = hashToken(`reset:${token}`);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (
      !record ||
      record.type !== ResetTokenType.RESET ||
      record.usedAt !== null ||
      record.expiresAt < now
    ) {
      throw new BadRequestError('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await lockResetAccount(tx, record.userId);
      const claimedAt = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          type: ResetTokenType.RESET,
          usedAt: null,
          expiresAt: { gt: claimedAt },
        },
        data: { usedAt: claimedAt },
      });

      if (claimed.count === 0) {
        throw new BadRequestError('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
      }

      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: claimedAt },
      });

      // Thu hồi tất cả refresh tokens để buộc đăng nhập lại
      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }
}
