/**
 * Mock Auth API, dùng khi VITE_USE_MOCK_API=true.
 * Có cùng tên hàm và kiểu trả về với auth-api.ts nên component không cần biết đang dùng bản nào.
 * Dữ liệu nằm ở src/test/mock-db.ts. Tài khoản demo: demo@unispace.vn và admin@unispace.vn, mật khẩu demo1234.
 */
import { MOCK_MAJORS, MOCK_UNIVERSITIES, mockDb } from '../../../test/mock-db';
import { mockSchool } from '../../../test/mock-school';
import { ApiError } from '../../../services/http-client';
import type { University } from '../../academic';
import type { LoginInput, PendingSignup, RegisterInput, User } from '../model/auth-schemas';

/** Giống BE (BR-F01-11): sai 5 lần thì khóa 15 phút; còn ≤ 2 lần thì báo trước. Đếm theo email, trong bộ nhớ. */
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const failures = new Map<string, { count: number; lockedUntil: number }>();

function lockedMessage(until: number) {
  const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60_000));
  return `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút hoặc dùng "Quên mật khẩu".`;
}

export async function login(input: LoginInput): Promise<User> {
  await mockDb.delay(500);
  const key = input.email.trim().toLowerCase();
  const record = failures.get(key) ?? { count: 0, lockedUntil: 0 };
  if (record.lockedUntil > Date.now()) throw new ApiError(429, lockedMessage(record.lockedUntil));
  const user = mockDb.findUserByEmail(input.email);
  if (!user || !mockDb.checkPassword(user.id, input.password)) {
    record.count += 1;
    if (record.count >= MAX_FAILS) {
      failures.set(key, { count: 0, lockedUntil: Date.now() + LOCK_MS });
      throw new ApiError(429, lockedMessage(Date.now() + LOCK_MS));
    }
    failures.set(key, record);
    const left = MAX_FAILS - record.count;
    throw new ApiError(
      401,
      left <= 2
        ? `Email hoặc mật khẩu không đúng. Còn ${left} lần thử trước khi bị tạm khóa 15 phút.`
        : 'Email hoặc mật khẩu không đúng.',
    );
  }
  failures.delete(key);
  // Giống BE: chỉ kiểm tra trạng thái sau khi mật khẩu đã đúng.
  if (mockDb.getAccount(user.id)?.status === 'BANNED') {
    throw new ApiError(403, 'Tài khoản của bạn đã bị khóa do vi phạm tiêu chuẩn.');
  }
  mockDb.session.start(user.id);
  return user;
}

/** Mock: mã đăng ký đúng luôn là 123456. */
export const MOCK_SIGNUP_CODE = '123456';
const MAX_CODE_ATTEMPTS = 5;
const pendingSignups = new Map<string, { input: RegisterInput; university: University; attempts: number }>();

export async function register(input: RegisterInput): Promise<PendingSignup> {
  await mockDb.delay(500);
  const domain = input.email.slice(input.email.lastIndexOf('@') + 1);
  const [universityId] = Object.entries(mockSchool.read().domains).find(([, domains]) => domains.includes(domain)) ?? [];
  const university = MOCK_UNIVERSITIES.find((item) => item.id === universityId);
  // Giống BE (BR-F14b-01, 15): trường chưa có ngành thì chưa mở đăng ký
  if (!university || !MOCK_MAJORS[university.id]?.some((major) => !major.archived)) {
    const message = 'Chỉ nhận email sinh viên của các trường được hỗ trợ.';
    throw new ApiError(400, message, { email: message }, { code: 'SCHOOL_EMAIL_REQUIRED' });
  }
  if (mockDb.findUserByEmail(input.email)) {
    throw new ApiError(409, 'Email này đã được sử dụng.', { email: 'Email này đã có tài khoản.' });
  }
  const signupId = crypto.randomUUID();
  pendingSignups.set(signupId, { input, university, attempts: 0 });
  return { signupId, email: `${input.email.slice(0, 1)}***@${domain}` };
}

function requirePending(signupId: string) {
  const pending = pendingSignups.get(signupId);
  if (pending) return pending;
  const message = 'Đăng ký này không còn hiệu lực. Hãy điền lại form đăng ký.';
  throw new ApiError(400, message, {}, { code: 'SIGNUP_EXPIRED' });
}

export async function resendSignupCode(signupId: string): Promise<void> {
  await mockDb.delay(400);
  requirePending(signupId).attempts = 0;
}

export async function confirmSignup(signupId: string, code: string): Promise<User> {
  await mockDb.delay(500);
  const pending = requirePending(signupId);
  if (pending.attempts >= MAX_CODE_ATTEMPTS) {
    throw new ApiError(400, 'Mã đã hết hiệu lực. Hãy gửi lại mã mới.', {}, { code: 'CODE_EXPIRED' });
  }
  if (code !== MOCK_SIGNUP_CODE) {
    pending.attempts += 1;
    const left = MAX_CODE_ATTEMPTS - pending.attempts;
    if (left === 0) {
      throw new ApiError(400, 'Bạn đã nhập sai quá nhiều lần. Hãy gửi lại mã mới.', {}, { code: 'CODE_EXPIRED' });
    }
    const message = `Mã không đúng. Còn ${left} lần thử.`;
    throw new ApiError(400, message, { code: message });
  }
  const { input, university } = pending;
  const userId = crypto.randomUUID();
  const user = mockDb.createAccount({
    email: input.email,
    password: input.password,
    profile: {
      userId,
      fullName: input.fullName,
      avatarUrl: null,
      coverUrl: null,
      schoolVerified: true,
      studentId: /^(\d{6,12})@/.exec(input.email)?.[1] ?? null, // giống BE (BR-F14b-22)
      university,
      major: null, // chưa có ngành → profileCompleted = false → chuyển sang trang hoàn thiện hồ sơ
      cohort: null,
      bio: '',
      skills: [],
      interests: [],
      links: { github: null, linkedin: null, portfolio: null },
      projects: [],
    },
  });
  mockSchool.update((store) => {
    store.verified[userId] = { universityId: university.id, email: input.email, verifiedAt: new Date().toISOString() };
  });
  pendingSignups.delete(signupId);
  mockDb.session.start(user.id);
  return user;
}

export async function logout(): Promise<void> {
  await mockDb.delay(200);
  mockDb.session.end();
}

export async function getMe(): Promise<User | null> {
  await mockDb.delay(200);
  const userId = mockDb.session.getUserId();
  return userId ? mockDb.findUserById(userId) : null;
}

/** Giống BE: luôn thành công, kể cả email không có tài khoản (chống dò email). */
export async function requestPasswordReset(email: string): Promise<void> {
  void email;
  await mockDb.delay(500);
}

/** Mock: mã OTP đúng luôn là 123456. */
export const MOCK_RESET_OTP = '123456';

export async function verifyResetOtp(email: string, otp: string): Promise<string> {
  await mockDb.delay(400);
  if (otp !== MOCK_RESET_OTP) throw new ApiError(400, 'Mã OTP không hợp lệ hoặc đã hết hạn.');
  return `mock-reset-${email}`;
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  void token;
  void newPassword;
  await mockDb.delay(400);
}
