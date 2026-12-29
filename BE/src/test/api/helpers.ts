import { after } from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../db/client.js';
import { signupCodeHash } from '../../services/signup.service.js';
import { UPLOAD_DIR } from '../../services/upload.service.js';

// Cần database đã seed (`npm run db:seed`) và server đang chạy (`npm run dev`).
// Chạy: npx tsx --test src/test/api/*.test.ts. CI chạy bước này sau khi build (job Backend).
export const API = process.env.API_URL ?? 'http://localhost:3000';
// Để tên và email không trùng giữa các lần chạy, và giữa các file chạy song song (3 số cuối lấy từ process.pid; PR #35).
export const RUN = Date.now() * 1000 + (process.pid % 1000);
const userIds: string[] = [];

export async function send(method: string, path: string, body?: object, cookie = '') {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, cookies: res.headers.getSetCookie() };
}

const CODE = '246810';
const { emailDomains: hcmuteDomains } = await prisma.university.findUniqueOrThrow({ where: { id: 'hcmute' } });
export const HCMUTE_MAIL = hcmuteDomains[0];

/** Gửi form đăng ký rồi nhập mã. Mã thật chỉ có trong email, nên đặt mã đã biết cho lần gửi mới nhất. */
export async function registerAccount(form: { email: string; fullName: string; password: string; [key: string]: unknown }) {
  const started = await send('POST', '/auth/register', { acceptTerms: true, ...form });
  assert.equal(started.status, 202, started.text);
  const { id } = await prisma.signupChallenge.findFirstOrThrow({ where: { email: form.email }, orderBy: { createdAt: 'desc' } });
  await prisma.signupChallenge.update({ where: { id }, data: { codeHash: signupCodeHash(id, CODE) } });
  const res = await send('POST', '/auth/register/confirm', { signupId: started.json.signupId, code: CODE });
  assert.equal(res.status, 201, res.text);
  userIds.push(res.json.id);
  return res;
}

/** Đăng ký một người dùng mới bằng email của trường (nên đã xác minh trường) và trả về hàm gửi request bằng phiên đăng nhập của người đó. */
export async function signUp(name: string, universityId: string) {
  const school = await prisma.university.findUniqueOrThrow({ where: { id: universityId } });
  const email = `${name.toLowerCase()}-${RUN}-${userIds.length}@${school.emailDomains[0]}`;
  const res = await registerAccount({ fullName: `Test ${name} ${RUN}`, email, password: 'demo1234' });
  const cookie = res.cookies.map((c) => c.split(';')[0]).join('; ');
  return {
    id: res.json.id as string,
    email,
    /** Cookie phiên đăng nhập, để mở socket (F09). */
    cookie,
    call: (method: string, path: string, body?: object) => send(method, path, body, cookie),
    /** Upload multipart một file (POST /uploads). */
    upload: async (fileName: string, type: string, bytes: number) => {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(bytes)], { type }), fileName);
      const r = await fetch(API + '/uploads', { method: 'POST', headers: { cookie }, body: form });
      const text = await r.text();
      return { status: r.status, text, json: text ? JSON.parse(text) : null };
    },
  };
}

export const lan = await signUp('lan', 'hcmute');
export const an = await signUp('an', 'hcmute');
export const binh = await signUp('binh', 'uit');
export const cuong = await signUp('cuong', 'hcmute');

/** Lan tạo một cộng đồng mới, mỗi test một cái để các test không ảnh hưởng nhau. */
export async function newCommunity(name: string, extra: object = {}) {
  const res = await lan.call('POST', '/communities', { name: `${name} ${RUN}`, type: 'INTEREST', ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

/** Người có tài khoản từ trước F14b: chưa xác minh trường. */
export const unverifySchool = (user: { id: string }) => prisma.schoolVerification.deleteMany({ where: { userId: user.id } });

/** F14: đánh dấu đã xác minh trường đang chọn (bỏ qua bước gửi mã), cho test không kiểm tra luồng xác minh. */
export async function verifySchool(user: { id: string }) {
  const { universityId } = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { universityId: true } });
  const data = { universityId: universityId!, email: `${user.id}@verified.test`, verifiedAt: new Date() };
  await prisma.schoolVerification.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
}

/**
 * Cộng đồng gắn trường do Lan tạo: Lan cần xác minh trường, cộng đồng chờ admin duyệt (BR-F14-06).
 * Test không kiểm tra bước duyệt thì mở luôn bằng Prisma.
 */
export async function newSchoolCommunity(name: string, extra: object = {}) {
  await verifySchool(lan);
  const res = await lan.call('POST', '/communities', { name: `${name} ${RUN}`, type: 'INTEREST', universityId: 'hcmute', ...extra });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.status, 'PENDING_APPROVAL');
  await prisma.community.update({ where: { id: res.json.id }, data: { status: 'ACTIVE' } });
  return res.json.id as string;
}

after(async () => {
  const uploads = await prisma.upload.findMany({ where: { ownerId: { in: userIds } }, select: { storedName: true } });
  await Promise.all(uploads.map((u) => unlink(path.join(UPLOAD_DIR, u.storedName)).catch(() => undefined)));
  // Ảnh hồ sơ (BR-F02-10) lưu ở uploads/profile, không có bản ghi Upload
  const profiles = await prisma.profile.findMany({ where: { userId: { in: userIds } }, select: { avatarUrl: true, coverUrl: true } });
  const profileFiles = profiles.flatMap((p) => [p.avatarUrl, p.coverUrl]).filter((u): u is string => !!u?.startsWith('/files/profile/'));
  await Promise.all(profileFiles.map((u) => unlink(path.join(UPLOAD_DIR, 'profile', path.basename(u))).catch(() => undefined)));
  // Kênh của cuộc trò chuyện 1-1 không tự xóa theo người dùng: xóa kênh trước (cuộc trò chuyện xóa theo)
  const directs = await prisma.directConversation.findMany({
    where: { OR: [{ userAId: { in: userIds } }, { userBId: { in: userIds } }] },
    select: { channelId: true },
  });
  await prisma.channel.deleteMany({ where: { id: { in: directs.map((d) => d.channelId) } } });
  await prisma.space.deleteMany({ where: { ownerId: { in: userIds } } });
  await prisma.community.deleteMany({ where: { createdById: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  // Môn tạo mới trong test (BR-F05-11) có RUN trong tên
  await prisma.subject.deleteMany({ where: { name: { contains: String(RUN) } } });
  await prisma.$disconnect();
});