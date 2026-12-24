import crypto from 'node:crypto';
import { prisma } from '../db/client.js';
import type { ViewerSchool } from '../policies/community.policy.js';
import { BadRequestError, ConflictError, NotFoundError, TooManyRequestsError } from '../utils/errors.js';
import { hashToken } from '../utils/jwt.js';
import { sendSchoolCodeEmail } from '../utils/mailer.js';

/** F14 — xác minh trường bằng mã gửi vào email trường. */
export const CODE_TTL_MS = 10 * 60_000;
export const RESEND_COOLDOWN_MS = 60_000;
export const MAX_SENDS_PER_HOUR = 5;
export const MAX_ATTEMPTS = 5;

/** Dùng trong `select` của Prisma để biết người dùng đã xác minh trường nào. */
export const verificationSelect = { schoolVerification: { select: { universityId: true } } } as const;

/** Xác minh chỉ có hiệu lực khi trùng trường đang chọn: đổi trường thì huy hiệu ẩn đi. */
export function isSchoolVerified(user: {
  universityId: string | null;
  schoolVerification: { universityId: string } | null;
}): boolean {
  return user.universityId !== null && user.schoolVerification?.universityId === user.universityId;
}

export async function schoolOf(userId: string | null): Promise<ViewerSchool> {
  if (!userId) return { universityId: null, schoolVerified: false };
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { universityId: true, role: true, ...verificationSelect },
  });
  if (!user) return { universityId: null, schoolVerified: false };
  return { universityId: user.universityId, schoolVerified: isSchoolVerified(user), isAdmin: user.role === 'ADMIN' };
}

/** "an.nguyen@gm.uit.edu.vn" → "a***@gm.uit.edu.vn": màn hình chỉ cần nhận ra hộp thư, không cần đủ địa chỉ. */
export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}

/** Chỉ khớp đúng tên miền đã khai báo, không nhận tên miền con tùy ý (BR-F14-02). */
export function emailMatchesDomains(email: string, domains: string[]): boolean {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return domains.some((d) => d.toLowerCase() === domain);
}

function codeHash(challengeId: string, code: string): string {
  return hashToken(`school:${challengeId}:${code}`);
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function loadUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      universityId: true,
      university: { select: { id: true, name: true, emailDomains: true } },
      schoolVerification: true,
    },
  });
  if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
  return user;
}

export class SchoolVerificationService {
  static async status(userId: string, now = new Date()) {
    const user = await loadUser(userId);
    const verification = user.schoolVerification;
    const verified = verification !== null && verification.universityId === user.universityId;
    const challenge = verified
      ? null
      : await prisma.schoolEmailChallenge.findFirst({
          where: { userId, universityId: user.universityId ?? '', expiresAt: { gt: now }, attempts: { lt: MAX_ATTEMPTS } },
          orderBy: { createdAt: 'desc' },
        });
    const latest = await prisma.schoolEmailChallenge.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
    const resendAt = latest ? new Date(latest.createdAt.getTime() + RESEND_COOLDOWN_MS) : null;

    return {
      status: verified ? ('VERIFIED' as const) : challenge ? ('PENDING' as const) : ('NONE' as const),
      university: user.university && { id: user.university.id, name: user.university.name },
      domains: user.university?.emailDomains ?? [],
      supported: (user.university?.emailDomains.length ?? 0) > 0,
      email: verified ? maskEmail(verification.email) : challenge ? maskEmail(challenge.email) : null,
      verifiedAt: verified ? verification.verifiedAt : null,
      codeExpiresAt: challenge?.expiresAt ?? null,
      resendAvailableAt: resendAt && resendAt > now ? resendAt : null,
    };
  }

  static async sendCode(userId: string, rawEmail: string, now = new Date()) {
    const email = rawEmail.trim().toLowerCase();
    const user = await loadUser(userId);
    const university = user.university;
    if (!university) {
      throw new BadRequestError('Hãy chọn trường trong hồ sơ trước khi xác minh.').withCode('NO_UNIVERSITY');
    }
    if (university.emailDomains.length === 0) {
      throw new BadRequestError(`${university.name} chưa hỗ trợ xác minh qua email.`).withCode('SCHOOL_UNSUPPORTED');
    }
    if (!emailMatchesDomains(email, university.emailDomains)) {
      const hint = university.emailDomains.map((d) => `@${d}`).join(', ');
      throw new BadRequestError('Email này không thuộc trường bạn đã chọn.', {
        email: `Dùng email trường có đuôi ${hint}.`,
      });
    }
    if (user.schoolVerification?.universityId === user.universityId) {
      throw new ConflictError('Bạn đã xác minh trường này rồi.');
    }
    const taken = await prisma.schoolVerification.findUnique({ where: { email } });
    if (taken && taken.userId !== userId) {
      throw new ConflictError('Email này đã được dùng để xác minh cho tài khoản khác.', {
        email: 'Email này đã được dùng để xác minh cho tài khoản khác.',
      });
    }

    const hourAgo = new Date(now.getTime() - 60 * 60_000);
    const recent = await prisma.schoolEmailChallenge.findMany({
      where: { userId, createdAt: { gt: hourAgo } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const sinceLast = recent[0] ? now.getTime() - recent[0].createdAt.getTime() : Infinity;
    if (sinceLast < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - sinceLast) / 1000);
      throw new TooManyRequestsError(`Vui lòng đợi ${wait} giây rồi gửi lại mã.`, wait).withCode('RESEND_COOLDOWN');
    }
    if (recent.length >= MAX_SENDS_PER_HOUR) {
      const oldest = recent[recent.length - 1].createdAt.getTime();
      const wait = Math.ceil((oldest + 60 * 60_000 - now.getTime()) / 1000);
      throw new TooManyRequestsError('Bạn đã gửi mã quá nhiều lần. Vui lòng thử lại sau.', wait).withCode(
        'TOO_MANY_CODES',
      );
    }

    const id = crypto.randomUUID();
    const code = crypto.randomInt(100000, 1000000).toString();
    await prisma.$transaction([
      // Mã cũ hết hiệu lực khi có mã mới; giữ dòng để đếm số lần gửi trong giờ, dọn sau 1 ngày.
      prisma.schoolEmailChallenge.updateMany({ where: { userId, expiresAt: { gt: now } }, data: { expiresAt: now } }),
      prisma.schoolEmailChallenge.deleteMany({
        where: { userId, createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60_000) } },
      }),
      prisma.schoolEmailChallenge.create({
        data: {
          id,
          userId,
          universityId: university.id,
          email,
          codeHash: codeHash(id, code),
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
          createdAt: now,
        },
      }),
    ]);

    try {
      await sendSchoolCodeEmail(email, code, university.name);
    } catch {
      console.error('Không gửi được email mã xác minh trường. Kiểm tra dịch vụ SMTP.');
      await prisma.schoolEmailChallenge.delete({ where: { id } });
      throw new BadRequestError('Chưa gửi được email. Vui lòng thử lại sau ít phút.').withCode('MAIL_FAILED');
    }
    return SchoolVerificationService.status(userId, now);
  }

  static async confirm(userId: string, code: string, now = new Date()) {
    const user = await loadUser(userId);
    const challenge = await prisma.schoolEmailChallenge.findFirst({
      where: { userId, expiresAt: { gt: now }, attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.universityId !== user.universityId) {
      throw new BadRequestError('Mã đã hết hạn hoặc không còn hiệu lực. Hãy gửi mã mới.').withCode('CODE_EXPIRED');
    }

    if (!sameHash(challenge.codeHash, codeHash(challenge.id, code))) {
      const attempts = challenge.attempts + 1;
      await prisma.schoolEmailChallenge.update({
        where: { id: challenge.id },
        data: { attempts, ...(attempts >= MAX_ATTEMPTS && { expiresAt: now }) },
      });
      const left = MAX_ATTEMPTS - attempts;
      throw left > 0
        ? new BadRequestError(`Mã không đúng. Còn ${left} lần thử.`, { code: `Mã không đúng. Còn ${left} lần thử.` })
        : new BadRequestError('Bạn đã nhập sai quá nhiều lần. Hãy gửi mã mới.').withCode('CODE_EXPIRED');
    }

    const taken = await prisma.schoolVerification.findUnique({ where: { email: challenge.email } });
    if (taken && taken.userId !== userId) {
      throw new ConflictError('Email này đã được dùng để xác minh cho tài khoản khác.');
    }
    const data = { universityId: challenge.universityId, email: challenge.email, verifiedAt: now };
    await prisma.$transaction([
      prisma.schoolVerification.upsert({ where: { userId }, create: { userId, ...data }, update: data }),
      prisma.schoolEmailChallenge.deleteMany({ where: { userId } }),
    ]);
    return SchoolVerificationService.status(userId, now);
  }

  /** Người dùng tự gỡ, hoặc admin thu hồi: hộp thư được giải phóng cho tài khoản khác. */
  static async remove(userId: string) {
    await prisma.$transaction([
      prisma.schoolVerification.deleteMany({ where: { userId } }),
      prisma.schoolEmailChallenge.deleteMany({ where: { userId } }),
    ]);
  }

  static async adminRevoke(userId: string) {
    const { count } = await prisma.schoolVerification.deleteMany({ where: { userId } });
    if (count === 0) throw new NotFoundError('Người dùng này chưa xác minh trường.');
  }

  static async listUniversities() {
    const rows = await prisma.university.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, emailDomains: true, _count: { select: { schoolVerifications: true } } },
    });
    return rows.map((u) => ({ id: u.id, name: u.name, emailDomains: u.emailDomains, verifiedCount: u._count.schoolVerifications }));
  }

  static async setDomains(universityId: string, domains: string[]) {
    const exists = await prisma.university.findUnique({ where: { id: universityId }, select: { id: true } });
    if (!exists) throw new NotFoundError('Không tìm thấy trường.');
    const emailDomains = [...new Set(domains.map((d) => d.trim().toLowerCase().replace(/^@/, '')))];
    const row = await prisma.university.update({
      where: { id: universityId },
      data: { emailDomains },
      select: { id: true, name: true, emailDomains: true, _count: { select: { schoolVerifications: true } } },
    });
    return { id: row.id, name: row.name, emailDomains: row.emailDomains, verifiedCount: row._count.schoolVerifications };
  }
}
