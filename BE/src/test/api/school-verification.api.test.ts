import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { hashToken } from '../../utils/jwt.js';
import { RUN, send, signUp as signUpVerified, unverifySchool } from './helpers.js';

/** Đăng ký giờ xác minh trường luôn (F14b); test ở đây cần người chưa xác minh. */
async function signUp(name: string, universityId: string) {
  const user = await signUpVerified(name, universityId);
  await unverifySchool(user);
  return user;
}

type User = Awaited<ReturnType<typeof signUp>>;

/** Mã thật chỉ in ra terminal BE: test thay mã của lần gửi gần nhất bằng mã đã biết. */
async function knownCode(user: User, code = '246810') {
  const latest = await prisma.schoolEmailChallenge.findFirstOrThrow({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
  await prisma.schoolEmailChallenge.update({ where: { id: latest.id }, data: { codeHash: hashToken(`school:${latest.id}:${code}`) } });
  return code;
}

/** Cho phép gửi lại ngay: lùi giờ gửi của các mã cũ ra ngoài thời gian chờ 60 giây. */
async function skipCooldown(user: User) {
  await prisma.schoolEmailChallenge.updateMany({
    where: { userId: user.id },
    data: { createdAt: new Date(Date.now() - 61_000) },
  });
}

const schoolEmail = (label: string) => `${label}.${RUN}@student.hcmute.edu.vn`;

async function verify(user: User, email: string) {
  const sent = await user.call('POST', '/me/school-verification/email', { email });
  assert.equal(sent.status, 200, sent.text);
  const done = await user.call('POST', '/me/school-verification/confirm', { code: await knownCode(user) });
  assert.equal(done.status, 200, done.text);
  return done.json;
}

test('AC-F14-01: gửi mã vào email trường, nhập đúng mã thì đã xác minh và hồ sơ có huy hiệu', async () => {
  const user = await signUp('xacminh', 'hcmute');
  const before = await user.call('GET', '/me/school-verification');
  assert.equal(before.status, 200, before.text);
  assert.equal(before.json.status, 'NONE');
  assert.equal(before.json.supported, true);
  assert.deepEqual(before.json.domains, ['student.hcmute.edu.vn']);
  assert.equal((await user.call('GET', '/profiles/me')).json.schoolVerified, false);

  const email = schoolEmail('xacminh');
  const sent = await user.call('POST', '/me/school-verification/email', { email });
  assert.equal(sent.status, 200, sent.text);
  assert.equal(sent.json.status, 'PENDING');
  assert.match(sent.json.email, /^x\*+@student\.hcmute\.edu\.vn$/, 'email được che');
  assert.ok(sent.json.resendAvailableAt, 'có thời điểm được gửi lại');

  const code = await knownCode(user);
  const wrong = await user.call('POST', '/me/school-verification/confirm', { code: '000000' });
  assert.equal(wrong.status, 400);
  assert.match(wrong.json.message, /Còn 4 lần thử/);

  const done = await user.call('POST', '/me/school-verification/confirm', { code });
  assert.equal(done.status, 200, done.text);
  assert.equal(done.json.status, 'VERIFIED');
  assert.ok(done.json.verifiedAt);
  assert.equal((await user.call('GET', '/profiles/me')).json.schoolVerified, true);
  assert.equal((await send('GET', `/profiles/${user.id}`)).json.schoolVerified, true, 'người khác cũng thấy huy hiệu');
  assert.equal((await user.call('POST', '/me/school-verification/email', { email })).status, 409, 'đã xác minh rồi');
});

test('AC-F14-02: email không thuộc trường đã chọn → 400; trường chưa có tên miền → SCHOOL_UNSUPPORTED', async () => {
  const user = await signUp('saiduoi', 'hcmute');
  for (const email of [`a.${RUN}@gmail.com`, `a.${RUN}@gm.uit.edu.vn`, `a.${RUN}@x.student.hcmute.edu.vn`]) {
    const res = await user.call('POST', '/me/school-verification/email', { email });
    assert.equal(res.status, 400, email);
    assert.match(res.json.fieldErrors.email, /@student\.hcmute\.edu\.vn/);
  }

  const saved = await prisma.university.findUniqueOrThrow({ where: { id: 'ueh' }, select: { emailDomains: true } });
  const other = await signUp('ueh', 'ueh');
  await prisma.university.update({ where: { id: 'ueh' }, data: { emailDomains: [] } });
  try {
    assert.equal((await other.call('GET', '/me/school-verification')).json.supported, false);
    const res = await other.call('POST', '/me/school-verification/email', { email: `b.${RUN}@st.ueh.edu.vn` });
    assert.equal(res.status, 400);
    assert.equal(res.json.code, 'SCHOOL_UNSUPPORTED');
  } finally {
    await prisma.university.update({ where: { id: 'ueh' }, data: { emailDomains: saved.emailDomains } });
  }
});

test('AC-F14-03: gửi lại trong 60 giây → 429 kèm Retry-After; gửi mã mới thì mã cũ hết hiệu lực', async () => {
  const user = await signUp('guilai', 'hcmute');
  const email = schoolEmail('guilai');
  assert.equal((await user.call('POST', '/me/school-verification/email', { email })).status, 200);
  const oldCode = await knownCode(user, '111111');

  const res = await fetch(`${process.env.API_URL ?? 'http://localhost:3000'}/me/school-verification/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: user.cookie },
    body: JSON.stringify({ email }),
  });
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get('retry-after')) > 0);

  await skipCooldown(user);
  assert.equal((await user.call('POST', '/me/school-verification/email', { email })).status, 200);
  const stale = await user.call('POST', '/me/school-verification/confirm', { code: oldCode });
  assert.equal(stale.status, 400, 'mã của lần gửi trước không còn dùng được');
});

test('AC-F14-04: nhập sai 5 lần thì mã hết hiệu lực, phải gửi mã mới', async () => {
  const user = await signUp('saima', 'hcmute');
  assert.equal((await user.call('POST', '/me/school-verification/email', { email: schoolEmail('saima') })).status, 200);
  const code = await knownCode(user);
  for (let i = 0; i < 5; i++) {
    assert.equal((await user.call('POST', '/me/school-verification/confirm', { code: '999999' })).status, 400);
  }
  const late = await user.call('POST', '/me/school-verification/confirm', { code });
  assert.equal(late.status, 400);
  assert.equal(late.json.code, 'CODE_EXPIRED');
  assert.equal((await user.call('GET', '/me/school-verification')).json.status, 'NONE');
});

test('AC-F14-05: một email trường chỉ xác minh cho một tài khoản; gỡ xác minh thì email được dùng lại', async () => {
  const first = await signUp('mot', 'hcmute');
  const second = await signUp('hai', 'hcmute');
  const email = schoolEmail('dungchung');
  await verify(first, email);

  const taken = await second.call('POST', '/me/school-verification/email', { email });
  assert.equal(taken.status, 409);
  assert.ok(taken.json.fieldErrors.email);

  assert.equal((await first.call('DELETE', '/me/school-verification')).status, 204);
  assert.equal((await first.call('GET', '/profiles/me')).json.schoolVerified, false);
  assert.equal((await verify(second, email)).status, 'VERIFIED');
});

test('AC-F14-06: đổi trường thì mất huy hiệu và không còn vào được cộng đồng nội bộ trường mới', async () => {
  const user = await signUp('doitruong', 'hcmute');
  await verify(user, schoolEmail('doitruong'));

  const moved = await user.call('PATCH', '/profiles/me', { universityId: 'uit' });
  assert.equal(moved.status, 200, moved.text);
  assert.equal(moved.json.schoolVerified, false);
  const status = (await user.call('GET', '/me/school-verification')).json;
  assert.equal(status.status, 'NONE');
  assert.equal(status.university.id, 'uit');

  const uit = await prisma.community.findFirstOrThrow({ where: { name: 'Sinh viên UIT', status: 'ACTIVE' } });
  const res = await user.call('POST', `/communities/${uit.id}/join`);
  assert.equal(res.status, 403);
  assert.equal(res.json.code, 'SCHOOL_NOT_VERIFIED');
});

test('AC-F14-07: cộng đồng chung của trường do admin tạo; cộng đồng gắn trường của người dùng cần xác minh và chờ duyệt', async () => {
  const user = await signUp('taocd', 'hcmute');
  const create = (body: object) => user.call('POST', '/communities', { name: `CĐ ${RUN} ${Math.random()}`, ...body });

  const official = await create({ type: 'UNIVERSITY', universityId: 'hcmute' });
  assert.equal(official.status, 403);
  assert.equal(official.json.code, 'UNIVERSITY_ADMIN_ONLY');

  const unverified = await create({ type: 'SUBJECT', universityId: 'hcmute' });
  assert.equal(unverified.status, 403);
  assert.equal(unverified.json.code, 'SCHOOL_NOT_VERIFIED');

  const free = await create({ type: 'INTEREST' });
  assert.equal(free.status, 201, free.text);
  assert.equal(free.json.status, 'ACTIVE', 'không gắn trường thì mở ngay');

  await verify(user, schoolEmail('taocd'));
  assert.equal((await create({ type: 'SUBJECT', universityId: 'uit' })).status, 403, 'không đứng tên trường khác');
  const subject = await create({ type: 'SUBJECT', universityId: 'hcmute', subjectCode: 'IT001' });
  assert.equal(subject.status, 201, subject.text);
  assert.equal(subject.json.status, 'PENDING_APPROVAL');
});

test('AC-F14-08: admin sửa tên miền email của trường, thấy và thu hồi xác minh của người dùng', async () => {
  const login = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
  const cookie = login.cookies.map((c) => c.split(';')[0]).join('; ');
  const admin = (method: string, path: string, body?: object) => send(method, path, body, cookie);

  const user = await signUp('thuhoi', 'hcmute');
  assert.equal((await user.call('GET', '/admin/universities')).status, 403);
  await verify(user, schoolEmail('thuhoi'));

  const list = await admin('GET', '/admin/universities');
  assert.equal(list.status, 200, list.text);
  const hcmute = list.json.find((u: { id: string }) => u.id === 'hcmute');
  assert.ok(hcmute.verifiedCount >= 1);

  const saved = hcmute.emailDomains as string[];
  try {
    const bad = await admin('PATCH', '/admin/universities/hcmute', { emailDomains: ['khong hop le'] });
    assert.equal(bad.status, 400);
    const ok = await admin('PATCH', '/admin/universities/hcmute', { emailDomains: ['@Student.HCMUTE.edu.vn', 'hcmute.edu.vn'] });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.json.emailDomains, ['student.hcmute.edu.vn', 'hcmute.edu.vn']);
  } finally {
    await admin('PATCH', '/admin/universities/hcmute', { emailDomains: saved });
  }

  const users = await admin('GET', `/users?search=${encodeURIComponent(`thuhoi`)}&limit=100`);
  const row = users.json.items.find((u: { id: string }) => u.id === user.id);
  assert.ok(row, "tìm thấy người dùng trong danh sách admin");
  assert.match(row.schoolVerification.email, /thuhoi/);

  assert.equal((await admin('DELETE', `/admin/users/${user.id}/school-verification`)).status, 204);
  assert.equal((await user.call('GET', '/profiles/me')).json.schoolVerified, false);
  assert.equal((await admin('DELETE', `/admin/users/${user.id}/school-verification`)).status, 404);
});
