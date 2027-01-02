import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prisma } from '../../db/client.js';
import { an, binh, lan, RUN, send } from './helpers.js';

// F02: xem và sửa hồ sơ. Ảnh hồ sơ: profile-media.api.test.ts; ngành và môn: academic.api.test.ts.

const edit = (body: object, user = lan) => user.call('PATCH', '/profiles/me', body);

test('AC-F02-05: chỉ chủ hồ sơ và admin thấy MSSV; không ai thấy email trong hồ sơ', async () => {
  const studentId = `SV${String(RUN).slice(-10)}`;
  const saved = await edit({ studentId });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.studentId, studentId);

  const login = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
  assert.equal(login.status, 200, login.text);
  const adminCookie = login.cookies.map((c) => c.split(';')[0]).join('; ');

  const url = `/profiles/${lan.id}`;
  const views = {
    'chính chủ': await lan.call('GET', '/profiles/me'),
    admin: await send('GET', url, undefined, adminCookie),
    'người khác': await an.call('GET', url),
    'khách (BR-F02-08)': await send('GET', url),
  };
  for (const [who, res] of Object.entries(views)) {
    assert.equal(res.status, 200, who);
    assert.equal(res.json.userId, lan.id, who);
    assert.ok(!res.text.includes(lan.email), `${who} không thấy email`);
    assert.ok(!res.text.toLowerCase().includes('password'), who);
  }
  assert.equal(views['chính chủ'].json.studentId, studentId);
  assert.equal(views.admin.json.studentId, studentId);
  assert.equal(views['người khác'].json.studentId, null);
  assert.equal(views['khách (BR-F02-08)'].json.studentId, null);
  assert.ok(!views['người khác'].text.includes(studentId));
});

test('AC-F02-06: link không phải http(s) hoặc 21 kỹ năng → 400 đúng trường, hồ sơ giữ nguyên', async () => {
  const before = (await lan.call('GET', '/profiles/me')).json;
  for (const link of ['javascript:alert(1)', 'data:text/html,x', 'github.com/lan', 'ftp://example.com', 'https://a b']) {
    for (const key of ['github', 'linkedin', 'portfolio']) {
      const res = await edit({ bio: 'không được lưu', links: { [key]: link } });
      assert.equal(res.status, 400, `${key}: ${link}`);
      assert.ok(Object.keys(res.json.fieldErrors).some((f) => f.startsWith('links')), res.text);
    }
  }

  const skills = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Kỹ năng ${i}`, level: 'BEGINNER' }));
  const tooMany = await edit({ skills: skills(21) });
  assert.equal(tooMany.status, 400);
  assert.ok(tooMany.json.fieldErrors.skills, tooMany.text);
  assert.deepEqual((await lan.call('GET', '/profiles/me')).json, before);

  assert.equal((await edit({ skills: skills(20) })).json.skills.length, 20);
});

test('BR-F02-04: các giới hạn khác khi sửa hồ sơ → 400', async () => {
  const cases: [object, string][] = [
    [{ fullName: 'A' }, 'fullName'],
    [{ fullName: 'x'.repeat(51) }, 'fullName'],
    [{ bio: 'x'.repeat(501) }, 'bio'],
    [{ cohort: 'x'.repeat(11) }, 'cohort'],
    [{ studentId: 'mã 01' }, 'studentId'],
    [{ interests: Array.from({ length: 11 }, (_, i) => `i${i}`) }, 'interests'],
    [{ skills: [{ name: 'React', level: 'SIÊU CẤP' }] }, 'skills'],
  ];
  for (const [body, field] of cases) {
    const res = await edit(body);
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 80));
    assert.ok(Object.keys(res.json.fieldErrors).some((f) => f.startsWith(field)), res.text);
  }
});

test('BR-F02-05: chỉ đổi trường được gửi; null thì xóa giá trị', async () => {
  const first = await edit({
    bio: 'Thích làm web',
    cohort: 'K22',
    studentId: '22110001',
    interests: ['Web'],
    links: { github: 'https://github.com/lan', portfolio: 'http://lan.example' },
  });
  assert.equal(first.status, 200, first.text);

  const second = await edit({ cohort: null, studentId: null, links: { github: null } });
  assert.equal(second.status, 200, second.text);
  const profile = (await lan.call('GET', '/profiles/me')).json;
  assert.equal(profile.bio, 'Thích làm web');
  assert.deepEqual(profile.interests, ['Web']);
  assert.equal(profile.cohort, null);
  assert.equal(profile.studentId, null);
  assert.deepEqual(profile.links, { github: null, linkedin: null, portfolio: 'http://lan.example' });
});

test('sửa hồ sơ: chưa đăng nhập → 401; không tự đổi được vai trò, trường hay email', async () => {
  assert.equal((await send('PATCH', '/profiles/me', { bio: 'x' })).status, 401);

  const fields = { email: true, role: true, status: true, universityId: true } as const;
  const before = await prisma.user.findUniqueOrThrow({ where: { id: binh.id }, select: fields });
  const res = await edit({ bio: 'Chào', role: 'ADMIN', status: 'BANNED', universityId: 'hcmute', email: 'x@y.z', userId: lan.id }, binh);
  assert.ok([200, 400].includes(res.status), res.text);
  assert.deepEqual(await prisma.user.findUniqueOrThrow({ where: { id: binh.id }, select: fields }), before);
  assert.notEqual((await lan.call('GET', '/profiles/me')).json.bio, 'Chào');
});
