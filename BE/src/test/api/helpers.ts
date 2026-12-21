import { after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';

// Cần database đã seed (`npm run db:seed`) và server đang chạy (`npm run dev`).
// Chạy: npx tsx --test src/test/api/*.test.ts. CI chạy bước này sau khi build (job Backend).
const API = process.env.API_URL ?? 'http://localhost:3000';
export const RUN = Date.now(); // để tên và email không trùng giữa các lần chạy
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

/** Đăng ký một người dùng mới và trả về hàm gửi request bằng phiên đăng nhập của người đó. */
async function signUp(name: string, universityId: string) {
  const email = `${name}-${RUN}-${userIds.length}@example.com`;
  const res = await send('POST', '/auth/register', {
    fullName: `Test ${name}`, email, password: 'demo1234', universityId, acceptTerms: true,
  });
  assert.equal(res.status, 201, res.text);
  userIds.push(res.json.id);
  const cookie = res.cookies.map((c) => c.split(';')[0]).join('; ');
  return {
    id: res.json.id as string,
    call: (method: string, path: string, body?: object) => send(method, path, body, cookie),
  };
}

export const lan = await signUp('lan', 'hcmute');
export const an = await signUp('an', 'hcmute');
export const binh = await signUp('binh', 'uit');

/** Lan tạo một cộng đồng mới, mỗi test một cái để các test không ảnh hưởng nhau. */
export async function newCommunity(name: string, extra: object = {}) {
  const res = await lan.call('POST', '/communities', { name: `${name} ${RUN}`, type: 'INTEREST', ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

after(async () => {
  await prisma.community.deleteMany({ where: { createdById: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});