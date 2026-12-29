import crypto from 'node:crypto';
import { Prisma, type SignupChallenge } from '@prisma/client';
import { prisma } from '../db/client.js';
import { AppError, BadRequestError, ConflictError, TooManyRequestsError } from '../utils/errors.js';
import { hashPassword } from '../utils/hash.js';
import { hashToken } from '../utils/jwt.js';
import { sendSignupCodeEmail } from '../utils/mailer.js';
import { studentIdFromEmail } from '../utils/student-id.js';
import type { RegisterDto } from '../validations/auth.validation.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { reindexUser } from './search-index.js';

/** F14b — đăng ký bằng email trường: gửi form → đăng ký chờ + mã 6 số → nhập đúng mã mới có tài khoản. */

const HOUR = 60 * 60_000;
const SIGNUP_TTL_MS = 24 * HOUR;
const CODE_TTL_MS = 10 * 60_000;
const RESEND_COOLDOWN_MS = 60_000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

export const signupCodeHash = (challengeId: string, code: string) => hashToken(`signup:${challengeId}:${code}`);

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function newCode(challengeId: string) {
  const code = crypto.randomInt(100000, 1000000).toString();
  return { code, codeHash: signupCodeHash(challengeId, code) };
}

/** BR-F14b-01, 15: trường khớp đúng đuôi email và đã có ngành để chọn. */
async function schoolOfEmail(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  const school = await prisma.university.findFirst({
    where: { emailDomains: { has: domain }, majors: { some: { archivedAt: null } } },
    select: { id: true, name: true },
  });
  if (school) return school;
  const message = 'Chỉ nhận email sinh viên của các trường được hỗ trợ.';
  throw new BadRequestError(message, { email: message }).withCode('SCHOOL_EMAIL_REQUIRED');
}

const emailTaken = () => new ConflictError('Email này đã được sử dụng.', { email: 'Email này đã có tài khoản.' });

/** Email đã có tài khoản, hoặc đã dùng để xác minh trường cho tài khoản khác (dữ liệu trước F14b). */
async function assertEmailFree(email: string) {
  const [user, verification] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.schoolVerification.findUnique({ where: { email }, select: { userId: true } }),
  ]);
  if (user || verification) throw emailTaken();
}

/** BR-F14b-05: đếm theo email, gồm cả các lần gửi form lại từ đầu. Khóa để hai yêu cầu cùng lúc không vượt giới hạn. */
async function reserveSend(tx: Prisma.TransactionClient, email: string, now: Date) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`signup:${email}`}))`;
  const rows = await tx.signupChallenge.findMany({ where: { email }, select: { sentAt: true } });
  const sent = rows
    .flatMap((r) => r.sentAt.map((d) => d.getTime()))
    .filter((t) => t > now.getTime() - HOUR)
    .sort((a, b) => b - a);
  const wait = (until: number) => Math.max(1, Math.ceil((until - now.getTime()) / 1000));
  if (sent.length >= MAX_SENDS_PER_HOUR) {
    const seconds = wait(sent[MAX_SENDS_PER_HOUR - 1] + HOUR);
    const message = `Email này đã nhận quá nhiều mã. Vui lòng thử lại sau ${Math.ceil(seconds / 60)} phút.`;
    throw new TooManyRequestsError(message, seconds).withCode('TOO_MANY_CODES');
  }
  if (sent.length > 0 && now.getTime() - sent[0] < RESEND_COOLDOWN_MS) {
    const seconds = wait(sent[0] + RESEND_COOLDOWN_MS);
    throw new TooManyRequestsError(`Vui lòng đợi ${seconds} giây rồi gửi lại mã.`, seconds).withCode('RESEND_COOLDOWN');
  }
}

/** BR-F14b-08: mail lỗi thì chạy `undo` để lần gửi đó không bị tính. */
async function deliver(email: string, code: string, schoolName: string, undo: () => Promise<unknown>) {
  try {
    await sendSignupCodeEmail(email, code, schoolName);
  } catch {
    console.error('Không gửi được email mã đăng ký. Kiểm tra dịch vụ SMTP.');
    await undo();
    throw new AppError(503, 'Chưa gửi được mã, vui lòng thử lại.').withCode('MAIL_FAILED');
  }
}

/** "22520001@gm.uit.edu.vn" → "2***@gm.uit.edu.vn" */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}

const pendingView = (signupId: string, email: string, now: Date) => ({
  signupId,
  email: maskEmail(email),
  expiresAt: new Date(now.getTime() + CODE_TTL_MS),
  resendAt: new Date(now.getTime() + RESEND_COOLDOWN_MS),
});

const signupGone = () =>
  new BadRequestError('Đăng ký này không còn hiệu lực. Hãy điền lại form đăng ký.').withCode('SIGNUP_EXPIRED');

export class SignupService {
  static async start(dto: RegisterDto, now = new Date()) {
    const { email } = dto;
    const school = await schoolOfEmail(email);
    await assertEmailFree(email);

    const id = crypto.randomUUID();
    const signupId = crypto.randomBytes(32).toString('hex');
    const { code, codeHash } = newCode(id);
    const passwordHash = await hashPassword(dto.password);
    await prisma.$transaction(async (tx) => {
      await reserveSend(tx, email, now);
      await tx.signupChallenge.create({
        data: {
          id,
          signupTokenHash: hashToken(signupId),
          email,
          fullName: dto.fullName,
          passwordHash,
          studentId: studentIdFromEmail(email),
          codeHash,
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
          sentAt: [now],
          createdAt: now,
        },
      });
    });
    await deliver(email, code, school.name, () => prisma.signupChallenge.deleteMany({ where: { id } }));
    return pendingView(signupId, email, now);
  }

  static async resend(signupId: string, now = new Date()) {
    const pending = await prisma.signupChallenge.findUnique({ where: { signupTokenHash: hashToken(signupId) } });
    if (!pending || pending.createdAt.getTime() < now.getTime() - SIGNUP_TTL_MS) throw signupGone();
    const { id, email } = pending;
    const school = await schoolOfEmail(email);
    await assertEmailFree(email);

    const { code, codeHash } = newCode(id);
    const previous = await prisma.$transaction(async (tx) => {
      await reserveSend(tx, email, now);
      const before = await tx.signupChallenge.findUnique({ where: { id } });
      if (!before) throw signupGone();
      await tx.signupChallenge.update({
        where: { id },
        data: { codeHash, attempts: 0, expiresAt: new Date(now.getTime() + CODE_TTL_MS), sentAt: [...before.sentAt, now] },
      });
      return before;
    });
    // Mail lỗi thì mã đã nhận trước đó vẫn dùng được.
    const { codeHash: oldHash, attempts, expiresAt, sentAt } = previous;
    await deliver(email, code, school.name, () =>
      prisma.signupChallenge.updateMany({ where: { id }, data: { codeHash: oldHash, attempts, expiresAt, sentAt } }),
    );
    return pendingView(signupId, email, now);
  }

  /** BR-F14b-06: đúng mã thì tạo tài khoản, hồ sơ, xác minh trường trong một transaction rồi đăng nhập luôn. */
  static async confirm(signupId: string, code: string, now = new Date()): Promise<AuthResult> {
    const tokenHash = hashToken(signupId);
    const pending = await prisma.signupChallenge.findUnique({ where: { signupTokenHash: tokenHash } });
    if (!pending || pending.createdAt.getTime() < now.getTime() - SIGNUP_TTL_MS) throw signupGone();
    const school = await schoolOfEmail(pending.email);

    // Trả kết quả thay vì ném lỗi trong transaction: số lần nhập sai phải được lưu lại.
    const result = await prisma
      .$transaction(async (tx) => {
        // Khóa dòng: nhiều mã gửi cùng lúc vẫn bị đếm đủ 5 lần.
        await tx.$queryRaw`SELECT id FROM signup_challenges WHERE id = ${pending.id} FOR UPDATE`;
        const row = await tx.signupChallenge.findUnique({ where: { id: pending.id } });
        if (!row) return { kind: 'gone' as const };
        if (row.expiresAt <= now || row.attempts >= MAX_ATTEMPTS) return { kind: 'expired' as const };
        if (!sameHash(row.codeHash, signupCodeHash(row.id, code))) {
          const attempts = row.attempts + 1;
          await tx.signupChallenge.update({ where: { id: row.id }, data: { attempts } });
          return { kind: 'wrong' as const, left: MAX_ATTEMPTS - attempts };
        }
        const user = await createAccount(tx, row, school.id, now);
        await tx.signupChallenge.delete({ where: { id: row.id } });
        return { kind: 'created' as const, user };
      })
      .catch((error: unknown) => {
        // BR-F14b-07: người khác đã xác nhận cùng email trước.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw emailTaken();
        throw error;
      });

    if (result.kind === 'gone') throw signupGone();
    if (result.kind === 'expired') {
      throw new BadRequestError('Mã đã hết hiệu lực. Hãy gửi lại mã mới.').withCode('CODE_EXPIRED');
    }
    if (result.kind === 'wrong') {
      if (result.left === 0) {
        throw new BadRequestError('Bạn đã nhập sai quá nhiều lần. Hãy gửi lại mã mới.').withCode('CODE_EXPIRED');
      }
      const message = `Mã không đúng. Còn ${result.left} lần thử.`;
      throw new BadRequestError(message, { code: message });
    }

    await reindexUser(result.user.id);
    return AuthService.issueSession(result.user, false);
  }
}

function createAccount(tx: Prisma.TransactionClient, row: SignupChallenge, universityId: string, now: Date) {
  return tx.user.create({
    data: {
      email: row.email,
      passwordHash: row.passwordHash,
      fullName: row.fullName,
      studentId: row.studentId,
      universityId,
      profileCompleted: false, // chưa có ngành
      profile: { create: { bio: '', skills: [], interests: [] } },
      schoolVerification: { create: { universityId, email: row.email, verifiedAt: now } },
    },
  });
}
