// Mock API xác minh trường (F14). Mã đúng luôn là MOCK_SCHOOL_CODE.
import { ApiError } from '../../../services/http-client';
import { mockDb, MOCK_UNIVERSITIES } from '../../../test/mock-db';
import { MOCK_SCHOOL_CODE, mockSchool } from '../../../test/mock-school';
import {
  schoolEmailError,
  type AdminUniversity,
  type SchoolVerification,
} from '../model/school-verification-schemas';

const TTL = 10 * 60_000;
const COOLDOWN = 60_000;

function me() {
  const userId = mockDb.session.getUserId();
  if (!userId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  return { userId, university: mockDb.getProfile(userId)?.university ?? null };
}

const mask = (email: string) => {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
};

function statusOf(userId: string, now = Date.now()): SchoolVerification {
  const { university } = me();
  const store = mockSchool.read();
  const domains = university ? (store.domains[university.id] ?? []) : [];
  const done = mockSchool.verificationOf(userId, store);
  const verified = !!university && !!done && done.universityId === university.id;
  const challenge = store.challenges[userId];
  const pending = !verified && challenge && challenge.expiresAt > now && challenge.universityId === university?.id;
  const resendAt = challenge ? challenge.sentAt + COOLDOWN : 0;
  return {
    status: verified ? 'VERIFIED' : pending ? 'PENDING' : 'NONE',
    university,
    domains,
    supported: domains.length > 0,
    email: verified && done ? mask(done.email) : pending ? mask(challenge.email) : null,
    verifiedAt: verified && done ? done.verifiedAt : null,
    codeExpiresAt: pending ? new Date(challenge.expiresAt).toISOString() : null,
    resendAvailableAt: resendAt > now ? new Date(resendAt).toISOString() : null,
  };
}

export async function getStatus(signal?: AbortSignal): Promise<SchoolVerification> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  return statusOf(me().userId);
}

export async function sendCode(rawEmail: string): Promise<SchoolVerification> {
  await mockDb.delay(500);
  const { userId, university } = me();
  const email = rawEmail.trim().toLowerCase();
  if (!university) throw new ApiError(400, 'Hãy chọn trường trong hồ sơ trước khi xác minh.', {}, { code: 'NO_UNIVERSITY' });
  const store = mockSchool.read();
  const domains = store.domains[university.id] ?? [];
  if (domains.length === 0) {
    throw new ApiError(400, `${university.name} chưa hỗ trợ xác minh qua email.`, {}, { code: 'SCHOOL_UNSUPPORTED' });
  }
  const invalid = schoolEmailError(email, domains);
  if (invalid) throw new ApiError(400, 'Email này không thuộc trường bạn đã chọn.', { email: invalid });
  const owner = Object.entries(store.verified).find(([, v]) => v.email === email)?.[0];
  if (mockSchool.isVerified(userId, university.id)) throw new ApiError(409, 'Bạn đã xác minh trường này rồi.');
  if (owner && owner !== userId) {
    const message = 'Email này đã được dùng để xác minh cho tài khoản khác.';
    throw new ApiError(409, message, { email: message });
  }
  const last = store.challenges[userId];
  if (last && Date.now() - last.sentAt < COOLDOWN) {
    const wait = Math.ceil((COOLDOWN - (Date.now() - last.sentAt)) / 1000);
    throw new ApiError(429, `Vui lòng đợi ${wait} giây rồi gửi lại mã.`, {}, { code: 'RESEND_COOLDOWN' });
  }
  mockSchool.update((s) => {
    s.challenges[userId] = { universityId: university.id, email, sentAt: Date.now(), expiresAt: Date.now() + TTL, attempts: 0 };
  });
  return statusOf(userId);
}

export async function confirmCode(code: string): Promise<SchoolVerification> {
  await mockDb.delay(400);
  const { userId, university } = me();
  const challenge = mockSchool.read().challenges[userId];
  if (!challenge || challenge.expiresAt <= Date.now() || challenge.universityId !== university?.id) {
    throw new ApiError(400, 'Mã đã hết hạn hoặc không còn hiệu lực. Hãy gửi mã mới.', {}, { code: 'CODE_EXPIRED' });
  }
  if (code !== MOCK_SCHOOL_CODE) {
    const attempts = challenge.attempts + 1;
    mockSchool.update((s) => {
      s.challenges[userId] = { ...challenge, attempts, expiresAt: attempts >= 5 ? Date.now() : challenge.expiresAt };
    });
    const left = 5 - attempts;
    if (left <= 0) {
      throw new ApiError(400, 'Bạn đã nhập sai quá nhiều lần. Hãy gửi mã mới.', {}, { code: 'CODE_EXPIRED' });
    }
    throw new ApiError(400, `Mã không đúng. Còn ${left} lần thử.`, { code: `Mã không đúng. Còn ${left} lần thử.` });
  }
  mockSchool.update((s) => {
    s.verified[userId] = { universityId: challenge.universityId, email: challenge.email, verifiedAt: new Date().toISOString() };
    s.removed = s.removed.filter((id) => id !== userId);
    delete s.challenges[userId];
  });
  return statusOf(userId);
}

export async function removeVerification(): Promise<void> {
  await mockDb.delay(300);
  const { userId } = me();
  mockSchool.update((s) => {
    mockSchool.remove(s, userId);
    delete s.challenges[userId];
  });
}

export async function listUniversities(): Promise<AdminUniversity[]> {
  await mockDb.delay(300);
  const store = mockSchool.read();
  return MOCK_UNIVERSITIES.map((u) => ({
    id: u.id,
    name: u.name,
    emailDomains: store.domains[u.id] ?? [],
    verifiedCount: Object.values(store.verified).filter((v) => v.universityId === u.id).length,
  }));
}

export async function setUniversityDomains(id: string, emailDomains: string[]): Promise<AdminUniversity> {
  await mockDb.delay(300);
  const university = MOCK_UNIVERSITIES.find((u) => u.id === id);
  if (!university) throw new ApiError(404, 'Không tìm thấy trường.');
  const clean = [...new Set(emailDomains.map((d) => d.trim().toLowerCase().replace(/^@/, '')))];
  const bad = clean.find((d) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d));
  if (bad) throw new ApiError(400, 'Dữ liệu không hợp lệ.', { emailDomains: `Tên miền không hợp lệ: ${bad}` });
  const store = mockSchool.update((s) => {
    s.domains[id] = clean;
  });
  return {
    id,
    name: university.name,
    emailDomains: clean,
    verifiedCount: Object.values(store.verified).filter((v) => v.universityId === id).length,
  };
}

export async function revokeUserVerification(userId: string): Promise<void> {
  await mockDb.delay(300);
  if (!mockSchool.verificationOf(userId)) throw new ApiError(404, 'Người dùng này chưa xác minh trường.');
  mockSchool.update((s) => mockSchool.remove(s, userId));
}
