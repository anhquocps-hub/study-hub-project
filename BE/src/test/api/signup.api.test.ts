import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { signupCodeHash } from '../../services/signup.service.js';
import { RUN, send } from './helpers.js';

const adminLogin = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
const adminCookie = adminLogin.cookies.map((c) => c.split(';')[0]).join('; ');
const admin = (method: string, path: string, body?: object) => send(method, path, body, adminCookie);

const PASSWORD = 'demo1234';
const CODE = '246810';
const uit = (name: string) => `${name}-${RUN}@gm.uit.edu.vn`;
const form = (email: string, extra: object = {}) => ({
  fullName: `Đăng ký ${RUN}`, email, password: PASSWORD, acceptTerms: true, ...extra,
});
const register = (email: string, extra: object = {}) => send('POST', '/auth/register', form(email, extra));
const confirm = (signupId: string, code = CODE) => send('POST', '/auth/register/confirm', { signupId, code });
const login = (email: string, password = PASSWORD) => send('POST', '/auth/login', { email, password });
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);

/** Mã thật chỉ có trong email: đặt mã đã biết cho đăng ký chờ mới nhất của email. */
async function setCode(email: string, code = CODE) {
  const { id } = await prisma.signupChallenge.findFirstOrThrow({ where: { email }, orderBy: { createdAt: 'desc' } });
  await prisma.signupChallenge.update({ where: { id }, data: { codeHash: signupCodeHash(id, code) } });
  return id;
}

/** Coi như các mã đã gửi từ lâu, để gửi tiếp mà không phải chờ 60 giây. */
const rewind = (id: string, minutes: number) =>
  prisma.signupChallenge.update({ where: { id }, data: { sentAt: [minutesAgo(minutes)] } });

after(async () => {
  await prisma.signupChallenge.deleteMany({ where: { email: { contains: String(RUN) } } });
  await prisma.user.deleteMany({ where: { fullName: `Đăng ký ${RUN}` } });
  await prisma.university.deleteMany({ where: { id: { in: [`x${RUN % 1e9}`] } } });
});

test('AC-F14b-01, 03, 06: gửi form → 202, chưa đăng nhập được; nhập đúng mã → 201, trường lấy từ đuôi email, đã xác minh', async () => {
  const email = uit('moi');
  const started = await register(` ${email.toUpperCase()} `, { universityId: 'hcmute' });
  assert.equal(started.status, 202, started.text);
  assert.equal(started.json.email, 'm***@gm.uit.edu.vn');
  assert.equal(started.cookies.length, 0, 'chưa có phiên');
  assert.ok(new Date(started.json.expiresAt) > new Date(started.json.resendAt));
  assert.equal(started.text.includes('code'), false);

  assert.equal((await login(email)).status, 401, 'chưa nhập mã thì như email không tồn tại');
  const pending = await prisma.signupChallenge.findFirstOrThrow({ where: { email } });
  assert.ok(pending.passwordHash.startsWith('$2'), 'mật khẩu đã băm');
  assert.notEqual(pending.signupTokenHash, started.json.signupId);

  await setCode(email);
  const done = await confirm(started.json.signupId);
  assert.equal(done.status, 201, done.text);
  assert.equal(done.json.profileCompleted, false);
  const cookie = done.cookies.map((c) => c.split(';')[0]).join('; ');
  const me = await send('GET', '/profiles/me', undefined, cookie);
  assert.equal(me.json.university.id, 'uit', 'bỏ qua universityId do client gửi');
  assert.equal(me.json.schoolVerified, true);
  assert.equal(me.json.studentId, null, 'email không phải dãy số thì không đoán MSSV');
  assert.equal(await prisma.signupChallenge.count({ where: { email } }), 0);
  assert.equal((await login(email)).status, 200);
  assert.equal((await register(email)).status, 409);
});

test('AC-F14b-16: email là dãy số thì MSSV lấy từ email, bỏ qua studentId do client gửi', async () => {
  const mssv = String(RUN).slice(-8);
  const email = `${mssv}@gm.uit.edu.vn`;
  const started = await register(email, { studentId: '99999999' });
  assert.equal(started.status, 202, started.text);
  await setCode(email);
  assert.equal((await confirm(started.json.signupId)).status, 201);
  const saved = await prisma.user.findUniqueOrThrow({ where: { email }, select: { studentId: true } });
  assert.equal(saved.studentId, mssv);
});

test('AC-F14b-02: email ngoài trường, tên miền con → 400 SCHOOL_EMAIL_REQUIRED, không lưu gì', async () => {
  for (const email of [`a-${RUN}@gmail.com`, `a-${RUN}@x.gm.uit.edu.vn`, `a-${RUN}@uit.edu.vn.evil.com`]) {
    const res = await register(email);
    assert.equal(res.status, 400, email);
    assert.equal(res.json.code, 'SCHOOL_EMAIL_REQUIRED');
    assert.ok(res.json.fieldErrors.email);
    assert.equal(await prisma.signupChallenge.count({ where: { email } }), 0);
  }
});

test('AC-F14b-04: sai mã 5 lần (kể cả gửi cùng lúc) hoặc quá hạn → mã hết hiệu lực, không có tài khoản', async () => {
  const email = uit('saima');
  const { json } = await register(email);
  const id = await setCode(email);
  const first = await confirm(json.signupId, '000000');
  assert.equal(first.status, 400);
  assert.match(first.json.fieldErrors.code, /Còn 4 lần/);
  const rest = await Promise.all(Array.from({ length: 6 }, () => confirm(json.signupId, '000000')));
  assert.equal(rest.filter((r) => r.json.fieldErrors?.code).length, 3, 'còn đúng 3 lần báo sai, lần thứ 5 khóa mã');
  const locked = await confirm(json.signupId);
  assert.equal(locked.json.code, 'CODE_EXPIRED', 'mã đúng cũng không dùng được nữa');

  // Gửi lại mã thì nhập tiếp được, rồi để mã quá hạn.
  await rewind(id, 2);
  assert.equal((await send('POST', '/auth/register/resend', { signupId: json.signupId })).status, 202);
  await setCode(email);
  await prisma.signupChallenge.update({ where: { id }, data: { expiresAt: minutesAgo(1) } });
  assert.equal((await confirm(json.signupId)).json.code, 'CODE_EXPIRED');
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test('BR-F14b-05: gửi lại trong 60 giây → 429; quá 5 mã mỗi giờ → 429, tính cả khi gửi form lại', async () => {
  const email = uit('gioihan');
  const { json } = await register(email);
  const again = await send('POST', '/auth/register/resend', { signupId: json.signupId });
  assert.equal(again.status, 429);
  assert.equal(again.json.code, 'RESEND_COOLDOWN');
  assert.equal((await register(email)).json.code, 'RESEND_COOLDOWN', 'gửi form lại cũng phải chờ');

  const { id } = await prisma.signupChallenge.findFirstOrThrow({ where: { email } });
  await prisma.signupChallenge.update({ where: { id }, data: { sentAt: [50, 40, 30, 20].map(minutesAgo) } });
  const both = await Promise.all([register(email), register(email)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [202, 429], 'hai yêu cầu cùng lúc chỉ một được gửi');
  const full = await register(email);
  assert.equal(full.status, 429);
  assert.equal(full.json.code, 'TOO_MANY_CODES');
});

test('AC-F14b-05, BR-F14b-07: hai người cùng email — mã của người này không dùng được cho người kia, ai xong trước có tài khoản', async () => {
  const email = uit('trungmail');
  const a = await register(email, { password: 'matkhauA1' });
  await rewind(await setCode(email, '111111'), 2);
  const b = await register(email, { password: 'matkhauB2' });
  assert.equal(b.status, 202, b.text);
  await setCode(email, '222222');

  assert.equal((await confirm(a.json.signupId, '222222')).status, 400);
  assert.equal((await confirm(a.json.signupId, '111111')).status, 201);
  assert.equal((await confirm(b.json.signupId, '222222')).status, 409);
  assert.equal((await login(email, 'matkhauA1')).status, 200);
  assert.equal((await login(email, 'matkhauB2')).status, 401);
});

test('signupId lạ hoặc đăng ký quá 24 giờ → 400 SIGNUP_EXPIRED', async () => {
  const unknown = await confirm('a'.repeat(64));
  assert.equal(unknown.status, 400);
  assert.equal(unknown.json.code, 'SIGNUP_EXPIRED');
  const email = uit('cu');
  const { json } = await register(email);
  const id = await setCode(email);
  await prisma.signupChallenge.update({ where: { id }, data: { createdAt: minutesAgo(25 * 60) } });
  assert.equal((await confirm(json.signupId)).json.code, 'SIGNUP_EXPIRED');
  assert.equal((await send('POST', '/auth/register/resend', { signupId: json.signupId })).json.code, 'SIGNUP_EXPIRED');
});

test('AC-F14b-07, 08, 10: trường chưa có ngành thì chưa đăng ký được; thêm ngành là được; bỏ đuôi thì chặn người mới', async () => {
  const id = `x${RUN % 1e9}`;
  const domain = `sv.${id}.edu.vn`;
  const email = `sv-${RUN}@${domain}`;
  const created = await admin('POST', '/admin/universities', { name: 'Đại học Kiểm Thử', shortName: id, emailDomains: [domain] });
  assert.equal(created.status, 201, created.text);
  const domainsOf = async () =>
    (await send('GET', '/universities')).json.find((u: { id: string }) => u.id === id).emailDomains;
  assert.deepEqual(await domainsOf(), []);
  assert.equal((await register(email)).json.code, 'SCHOOL_EMAIL_REQUIRED');

  assert.equal((await admin('POST', `/admin/universities/${id}/majors`, { name: 'Báo chí' })).status, 201);
  assert.deepEqual(await domainsOf(), [domain]);
  const { json } = await register(email);
  await setCode(email);
  const done = await confirm(json.signupId);
  assert.equal(done.status, 201, done.text);
  const cookie = done.cookies.map((c) => c.split(';')[0]).join('; ');
  const community = await prisma.community.findFirstOrThrow({ where: { universityId: id } });
  assert.equal((await send('POST', `/communities/${community.id}/join`, undefined, cookie)).status, 200);

  const other = `sv.moi-${id}.edu.vn`;
  assert.equal((await admin('PATCH', `/admin/universities/${id}`, { emailDomains: [other] })).status, 200);
  assert.equal((await register(`khac-${RUN}@${domain}`)).json.code, 'SCHOOL_EMAIL_REQUIRED');
  assert.equal((await login(email)).status, 200, 'người đã có tài khoản không bị ảnh hưởng');
});
