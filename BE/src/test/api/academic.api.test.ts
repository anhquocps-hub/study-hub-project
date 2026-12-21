import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, binh, lan, send } from './helpers.js';

// Cần đã chạy `npm run db:seed` (môn học mẫu cho các ngành).

async function subjectsOf(universityId: string, majorId: string) {
  const res = await send('GET', `/subjects?universityId=${universityId}&majorId=${majorId}`);
  assert.equal(res.status, 200, res.text);
  return res.json as { id: string; code: string | null; name: string; credits: number | null }[];
}

test('GET /subjects trả môn của ngành, ngành khác trường thì rỗng, thiếu ngành thì 400', async () => {
  const subjects = await subjectsOf('hcmute', 'hcmute_se');
  assert.ok(subjects.some((s) => s.code === 'IT204' && s.name === 'Cơ sở dữ liệu'));
  assert.deepEqual(await subjectsOf('hcmute', 'uit_se'), []);

  const missing = await send('GET', '/subjects?universityId=hcmute');
  assert.equal(missing.status, 400);
  assert.ok(missing.json.fieldErrors.majorId);
});

test('chưa đăng nhập thì không xem, không lưu được hồ sơ học thuật', async () => {
  assert.equal((await send('GET', '/profiles/me/academic')).status, 401);
  assert.equal((await send('PUT', '/profiles/me/academic', { universityId: 'hcmute', majorId: 'hcmute_se' })).status, 401);
});

test('người mới chưa có ngành; lưu xong thì profileCompleted = true và đọc lại đúng môn', async () => {
  const before = await lan.call('GET', '/profiles/me/academic');
  assert.equal(before.status, 200);
  assert.deepEqual(before.json, { universityId: 'hcmute', majorId: null, subjectIds: [] });
  assert.equal((await lan.call('GET', '/auth/me')).json.profileCompleted, false);

  const [db, web] = await subjectsOf('hcmute', 'hcmute_se');
  const saved = await lan.call('PUT', '/profiles/me/academic', {
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    subjectIds: [db.id, web.id, db.id],
  });
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(saved.json.subjectIds, [db.id, web.id]);

  assert.equal((await lan.call('GET', '/auth/me')).json.profileCompleted, true);
  const after = await lan.call('GET', '/profiles/me/academic');
  assert.equal(after.json.majorId, 'hcmute_se');
  assert.deepEqual(new Set(after.json.subjectIds), new Set([db.id, web.id]));

  // Lưu lại với danh sách khác thì thay thế, không cộng dồn
  await lan.call('PUT', '/profiles/me/academic', { universityId: 'hcmute', majorId: 'hcmute_se', subjectIds: [web.id] });
  assert.deepEqual((await lan.call('GET', '/profiles/me/academic')).json.subjectIds, [web.id]);
});

test('ngành không thuộc trường → 400 ở majorId', async () => {
  const res = await an.call('PUT', '/profiles/me/academic', { universityId: 'hcmute', majorId: 'uit_se', subjectIds: [] });
  assert.equal(res.status, 400);
  assert.ok(res.json.fieldErrors.majorId);
  assert.equal((await an.call('GET', '/auth/me')).json.profileCompleted, false);
});

test('môn của trường khác → 400 ở subjectIds', async () => {
  const [uitSubject] = await subjectsOf('uit', 'uit_cs');
  const res = await binh.call('PUT', '/profiles/me/academic', {
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    subjectIds: [uitSubject.id],
  });
  assert.equal(res.status, 400);
  assert.ok(res.json.fieldErrors.subjectIds);
});

test('chọn quá 12 môn → 400', async () => {
  const ids = Array.from({ length: 13 }, (_, i) => `subject-${i}`);
  const res = await binh.call('PUT', '/profiles/me/academic', { universityId: 'uit', majorId: 'uit_cs', subjectIds: ids });
  assert.equal(res.status, 400);
  assert.ok(res.json.fieldErrors.subjectIds);
});
