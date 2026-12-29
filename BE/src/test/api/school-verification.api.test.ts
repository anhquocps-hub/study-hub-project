import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUN, send, signUp, unverifySchool, verifySchool } from './helpers.js';

test('AC-F14b-06: gửi universityId khi sửa hồ sơ hoặc onboarding thì trường không đổi', async () => {
  const user = await signUp('giutruong', 'hcmute');
  const patched = await user.call('PATCH', '/profiles/me', { universityId: 'uit', bio: 'Xin chào' });
  assert.equal(patched.status, 200, patched.text);
  assert.equal(patched.json.university.id, 'hcmute');
  assert.equal(patched.json.schoolVerified, true);

  const wrongSchool = await user.call('PUT', '/profiles/me/academic', { universityId: 'uit', majorId: 'uit_se' });
  assert.equal(wrongSchool.status, 400, 'ngành của trường khác');
  const saved = await user.call('PUT', '/profiles/me/academic', { universityId: 'uit', majorId: 'hcmute_se' });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.universityId, 'hcmute');
  assert.equal((await user.call('GET', '/auth/me')).json.profileCompleted, true);
});

test('AC-F14-07: cộng đồng chung của trường do admin tạo; cộng đồng gắn trường của người dùng cần xác minh và chờ duyệt', async () => {
  const user = await signUp('taocd', 'hcmute');
  await unverifySchool(user);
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

  await verifySchool(user);
  assert.equal((await create({ type: 'SUBJECT', universityId: 'uit' })).status, 403, 'không đứng tên trường khác');
  const subject = await create({ type: 'SUBJECT', universityId: 'hcmute', subjectCode: 'IT001' });
  assert.equal(subject.status, 201, subject.text);
  assert.equal(subject.json.status, 'PENDING_APPROVAL');
});

test('AC-F14-08: admin sửa tên miền email của trường và thấy email trường của người dùng', async () => {
  const login = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
  const cookie = login.cookies.map((c) => c.split(';')[0]).join('; ');
  const admin = (method: string, path: string, body?: object) => send(method, path, body, cookie);

  const user = await signUp('quantri', 'ussh');
  assert.equal((await user.call('GET', '/admin/universities')).status, 403);
  const list = await admin('GET', '/admin/universities');
  assert.equal(list.status, 200, list.text);
  const school = list.json.find((u: { id: string }) => u.id === 'ussh');
  assert.ok(school.verifiedCount >= 1);

  const saved = school.emailDomains as string[];
  try {
    const bad = await admin('PATCH', '/admin/universities/ussh', { emailDomains: ['khong hop le'] });
    assert.equal(bad.status, 400);
    const ok = await admin('PATCH', '/admin/universities/ussh', { emailDomains: [`@${saved[0].toUpperCase()}`, 'sv.hcmussh.edu.vn'] });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.json.emailDomains, [saved[0], 'sv.hcmussh.edu.vn']);
  } finally {
    await admin('PATCH', '/admin/universities/ussh', { emailDomains: saved });
  }

  const users = await admin('GET', `/users?search=quantri&limit=100`);
  const row = users.json.items.find((u: { id: string }) => u.id === user.id);
  assert.equal(row.schoolVerification.email, user.email);
});
