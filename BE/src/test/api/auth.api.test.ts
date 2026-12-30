import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { prisma } from '../../db/client.js';
import { hashToken } from '../../utils/jwt.js';
import { HCMUTE_MAIL, RUN, send, signUp } from './helpers.js';

const PASSWORD = 'demo1234';

/** Lấy cookie name=value từ header Set-Cookie để gửi lại. */
const cookieOf = (cookies: string[], name: string) =>
  cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith(`${name}=`)) ?? '';

const login = (email: string, password = PASSWORD) => send('POST', '/auth/login', { email, password });

test('AC-F01-01: đăng ký và nhập mã → 201, đặt cookie phiên, /auth/me trả đúng người, không lộ mật khẩu', async () => {
  const user = await signUp('dk', 'hcmute');
  const me = await send('GET', '/auth/me', undefined, user.cookie);
  assert.equal(me.status, 200, me.text);
  assert.equal(me.json.email, user.email);
  assert.equal(me.json.role, 'USER');
  assert.equal(me.json.profileCompleted, false, 'chưa có ngành');
  assert.equal(me.text.toLowerCase().includes('password'), false);
});

test('AC-F01-02: đăng ký sai — email trùng 409, chưa đồng ý điều khoản 400, mật khẩu ngắn 400', async () => {
  const user = await signUp('trung', 'hcmute');
  const base = { fullName: `Test trùng ${RUN}`, password: PASSWORD, acceptTerms: true };

  const dup = await send('POST', '/auth/register', { ...base, email: user.email.toUpperCase() });
  assert.equal(dup.status, 409, 'email so không phân biệt hoa thường');
  assert.ok(dup.json.fieldErrors.email);

  const fresh = `moi-${RUN}@${HCMUTE_MAIL}`;
  assert.equal((await send('POST', '/auth/register', { ...base, email: fresh, acceptTerms: false })).status, 400);
  const short = await send('POST', '/auth/register', { ...base, email: fresh, password: '123' });
  assert.equal(short.status, 400);
  assert.ok(short.json.fieldErrors.password);
  assert.equal(await prisma.user.count({ where: { email: fresh } }), 0, 'không tạo tài khoản nào');
  assert.equal(await prisma.signupChallenge.count({ where: { email: fresh } }), 0, 'không gửi mã');
});

test('AC-F01-14: BE kiểm luật mật khẩu như FE — thiếu chữ số / chữ cái → 400, không lưu gì', async () => {
  const base = { fullName: `Test luật ${RUN}`, acceptTerms: true };
  const fresh = (tag: string) => `luat-${tag}-${RUN}@${HCMUTE_MAIL}`;

  for (const [tag, password] of [['so', 'chicochucai'], ['chu', '1234567890']] as const) {
    const res = await send('POST', '/auth/register', { ...base, email: fresh(tag), password });
    assert.equal(res.status, 400, tag);
    assert.ok(res.json.fieldErrors.password, tag);
  }
  assert.equal(await prisma.signupChallenge.count({ where: { email: { startsWith: 'luat-', contains: String(RUN) } } }), 0);
});

test('AC-F01-14: đặt lại mật khẩu cũng theo luật chữ cái + chữ số', async () => {
  const res = await send('POST', '/auth/reset-password', { token: 'a'.repeat(64), newPassword: 'khongcoso' });
  assert.equal(res.status, 400);
  assert.ok(res.json.fieldErrors.newPassword);
});

test('AC-F01-03: đăng nhập — đúng thì 200 + cookie; sai mật khẩu và email không tồn tại cùng một câu 401', async () => {
  const user = await signUp('dn', 'hcmute');
  const ok = await login(` ${user.email.toUpperCase()} `);
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.id, user.id);
  assert.ok(cookieOf(ok.cookies, 'accessToken') && cookieOf(ok.cookies, 'refreshToken'));
  assert.ok(ok.cookies.every((c) => /HttpOnly/i.test(c)), 'cookie phiên là HttpOnly');

  const wrong = await login(user.email, 'sai-mat-khau');
  const unknown = await login(`khong-ton-tai-${RUN}@example.com`, 'sai-mat-khau');
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.json.message, unknown.json.message, 'không lộ email nào có tài khoản');
});

test('chưa đăng nhập gọi API cần phiên → 401', async () => {
  assert.equal((await send('GET', '/auth/me')).status, 401);
  assert.equal((await send('GET', '/me/notifications')).status, 401);
});

test('AC-F01-06, 07, 13: làm mới phiên xoay refresh token; dùng lại token cũ quá 15 giây → 401 và thu hồi hết; đăng xuất thì token hết dùng ngay', async () => {
  const user = await signUp('phien', 'hcmute');
  const first = cookieOf((await login(user.email)).cookies, 'refreshToken');

  const rotated = await send('POST', '/auth/refresh', undefined, first);
  assert.equal(rotated.status, 200, rotated.text);
  const second = cookieOf(rotated.cookies, 'refreshToken');
  assert.ok(second && second !== first, 'token mới khác token cũ');

  // Nhiều tab làm mới cùng lúc: token vừa bị thay vẫn dùng được trong 15 giây ân hạn
  assert.equal((await send('POST', '/auth/refresh', undefined, first)).status, 200, 'trong khoảng ân hạn');
  // Quá ân hạn mà còn dùng token cũ = nghi bị lộ: chặn và thu hồi mọi phiên của người đó
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, rotatedAt: { not: null } },
    data: { rotatedAt: new Date(Date.now() - 20_000) },
  });
  assert.equal((await send('POST', '/auth/refresh', undefined, first)).status, 401, 'quá ân hạn');
  assert.equal((await send('POST', '/auth/refresh', undefined, second)).status, 401, 'phiên mới nhất cũng bị thu hồi');

  const fresh = cookieOf((await login(user.email)).cookies, 'refreshToken');
  assert.equal((await send('POST', '/auth/logout', undefined, fresh)).status < 300, true);
  assert.equal((await send('POST', '/auth/refresh', undefined, fresh)).status, 401);
});

test('AC-F01-08: quên mật khẩu — trả cùng một câu dù email có hay không', async () => {
  const user = await signUp('quen', 'hcmute');
  const known = await send('POST', '/auth/forgot-password', { email: user.email });
  const unknown = await send('POST', '/auth/forgot-password', { email: `khong-${RUN}@example.com` });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.equal(known.json.message, unknown.json.message);
});

/** Ghi sẵn một mã OTP đã biết (thay cho việc đọc email). */
async function seedOtp(userId: string, otp: string) {
  await prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  const id = crypto.randomUUID();
  await prisma.passwordResetToken.create({
    data: { id, userId, type: 'OTP', tokenHash: hashToken(`otp:${id}:${otp}`), expiresAt: new Date(Date.now() + 5 * 60_000) },
  });
}

test('AC-F01-09: đặt lại mật khẩu — OTP đúng cho mã đặt lại; đổi xong mật khẩu cũ hết dùng, phiên cũ bị thu hồi, mã không dùng lại được', async () => {
  const user = await signUp('datlai', 'hcmute');
  const oldRefresh = cookieOf((await login(user.email)).cookies, 'refreshToken');
  await seedOtp(user.id, '123456');

  assert.equal((await send('POST', '/auth/verify-reset-otp', { email: user.email, otp: '000000' })).status, 400);
  const verified = await send('POST', '/auth/verify-reset-otp', { email: user.email, otp: '123456' });
  assert.equal(verified.status, 200, verified.text);
  const { resetToken } = verified.json;

  const reset = await send('POST', '/auth/reset-password', { token: resetToken, newPassword: 'matkhau-moi-1' });
  assert.ok(reset.status < 300, reset.text);
  assert.equal((await login(user.email)).status, 401, 'mật khẩu cũ');
  assert.equal((await login(user.email, 'matkhau-moi-1')).status, 200, 'mật khẩu mới');
  assert.equal((await send('POST', '/auth/refresh', undefined, oldRefresh)).status, 401, 'phiên cũ bị thu hồi');
  assert.equal((await send('POST', '/auth/reset-password', { token: resetToken, newPassword: 'lan-nua-2' })).status, 400);
});

test('AC-F01-09: OTP nhập sai 5 lần thì mã bị hủy, kể cả nhập đúng sau đó', async () => {
  const user = await signUp('otp', 'hcmute');
  await seedOtp(user.id, '654321');
  for (let i = 0; i < 5; i++) {
    assert.equal((await send('POST', '/auth/verify-reset-otp', { email: user.email, otp: '111111' })).status, 400);
  }
  assert.equal((await send('POST', '/auth/verify-reset-otp', { email: user.email, otp: '654321' })).status, 400);
});

test('AC-F01-15: tối đa 5 mã đặt lại mật khẩu mỗi giờ; hết lượt vẫn trả cùng một câu', async () => {
  const user = await signUp('gioihanma', 'hcmute');
  const otps = { userId: user.id, type: 'OTP' as const };
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
  for (const minutes of [50, 40, 30, 20, 10]) {
    await prisma.passwordResetToken.create({
      data: { ...otps, tokenHash: crypto.randomUUID(), createdAt: ago(minutes), expiresAt: ago(minutes - 5), usedAt: ago(minutes) },
    });
  }
  const forgot = (email: string) => send('POST', '/auth/forgot-password', { email });

  const capped = await forgot(user.email);
  const unknown = await forgot(`khong-co-${RUN}@example.com`);
  assert.equal(capped.status, 200);
  assert.deepEqual(capped.json, unknown.json, 'không lộ email có tài khoản');
  assert.equal(await prisma.passwordResetToken.count({ where: otps }), 5, 'không tạo mã thứ 6');
});

test('AC-F01-16: thử mã OTP 10 lần thì khóa (429 OTP_LOCKED), kể cả mã đúng và email không có tài khoản', async () => {
  const user = await signUp('thuma', 'hcmute');
  await seedOtp(user.id, '654321');
  for (const email of [user.email, `khong-otp-${RUN}@example.com`]) {
    const verify = (otp: string) => send('POST', '/auth/verify-reset-otp', { email, otp });
    // Gửi cùng lúc: vẫn chỉ 10 lần được kiểm tra
    const replies = await Promise.all(Array.from({ length: 15 }, () => verify('111111')));
    assert.equal(replies.filter((r) => r.status === 400).length, 10, email);
    assert.equal(replies.filter((r) => r.status === 429).length, 5, email);
    const locked = await verify('654321');
    assert.equal(locked.status, 429, email);
    assert.equal(locked.json.code, 'OTP_LOCKED');
  }
});

test('AC-F01-11: sai mật khẩu 5 lần thì khóa đăng nhập 15 phút (429 + Retry-After), kể cả khi sau đó nhập đúng', async () => {
  const user = await signUp('khoa', 'hcmute');
  const replies = [];
  for (let i = 0; i < 4; i++) replies.push(await login(user.email, 'sai-mat-khau'));
  assert.ok(replies.every((r) => r.status === 401));
  assert.match(replies[3].json.message, /Còn 1 lần thử/, 'báo trước khi sắp bị khóa');

  const fifth = await login(user.email, 'sai-mat-khau');
  assert.equal(fifth.status, 429, fifth.text);
  assert.equal(fifth.json.code, 'LOGIN_LOCKED');
  assert.match(fifth.json.message, /thử lại sau 15 phút/);

  const res = await fetch(`${process.env.API_URL ?? 'http://localhost:3000'}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  assert.equal(res.status, 429, 'mật khẩu đúng cũng bị chặn khi đang khóa');
  assert.ok(Number(res.headers.get('retry-after')) > 800);
});

test('AC-F01-12: đăng nhập đúng xóa bộ đếm sai', async () => {
  const user = await signUp('reset-dem', 'hcmute');
  for (let i = 0; i < 4; i++) await login(user.email, 'sai-mat-khau');
  assert.equal((await login(user.email)).status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await login(user.email, 'sai-mat-khau')).status, 401);
});
