import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { RUN, send, signUp } from './helpers.js';

// F14b — Admin quản lý trường và ngành (BR-F14b-12 → 21).
const login = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
const cookie = login.cookies.map((c) => c.split(';')[0]).join('; ');
const admin = (method: string, path: string, body?: object) => send(method, path, body, cookie);

const tag = (RUN % 1e8).toString(36);
const created: string[] = [];

async function newUniversity(suffix: string) {
  const shortName = `T${tag}${suffix}`.toUpperCase();
  const res = await admin('POST', '/admin/universities', {
    name: `Trường thử ${RUN} ${suffix}`, shortName, emailDomains: [`@SV.${shortName}.edu.vn`],
  });
  assert.equal(res.status, 201, res.text);
  created.push(res.json.id);
  return res.json as { id: string; name: string; emailDomains: string[]; majorCount: number };
}

const addMajor = async (universityId: string, name: string) => {
  const res = await admin('POST', `/admin/universities/${universityId}/majors`, { name });
  assert.equal(res.status, 201, res.text);
  return res.json as { id: string; name: string; studentCount: number; archived: boolean };
};
const open = async (universityId: string) =>
  ((await send('GET', `/majors?universityId=${universityId}`)).json as { name: string }[]).map((m) => m.name);
const all = async (universityId: string) =>
  (await send('GET', `/majors?universityId=${universityId}&includeArchived=true`)).json as { id: string; name: string; archived?: true }[];

/** Người dùng thuộc trường thử, đang học ngành này. */
async function student(name: string, universityId: string, majorId: string) {
  const user = await signUp(name, 'hcmute');
  await prisma.user.update({ where: { id: user.id }, data: { universityId, profileCompleted: true } });
  await prisma.profile.update({ where: { userId: user.id }, data: { majorId } });
  return user;
}

after(async () => {
  await prisma.community.deleteMany({ where: { universityId: { in: created } } });
  await prisma.university.deleteMany({ where: { id: { in: created } } });
});

test('AC-F14b-07: admin thêm trường kèm cộng đồng chung; đuôi trùng, đuôi công cộng, tên viết tắt trùng bị từ chối', async () => {
  const uni = await newUniversity('A');
  assert.match(uni.name, /\(T.+A\)$/, 'tên có kèm tên viết tắt');
  assert.deepEqual(uni.emailDomains, [`sv.${uni.id}.edu.vn`]);
  assert.equal(uni.majorCount, 0);
  const community = await prisma.community.findFirstOrThrow({ where: { universityId: uni.id } });
  assert.deepEqual([community.type, community.visibility, community.status], ['UNIVERSITY', 'SCHOOL_ONLY', 'ACTIVE']);

  const create = (body: object) =>
    admin('POST', '/admin/universities', { name: 'Trường không tạo được', shortName: `Z${tag}`, emailDomains: ['z.edu.vn'], ...body });
  const taken = await create({ emailDomains: ['gm.uit.edu.vn'] });
  assert.equal(taken.status, 409, taken.text);
  assert.equal(taken.json.code, 'DOMAIN_TAKEN');
  assert.match(taken.json.message, /UIT/);
  const open = await create({ emailDomains: ['gmail.com'] });
  assert.equal(open.status, 400);
  assert.equal(open.json.code, 'PUBLIC_EMAIL_DOMAIN');
  const dup = await create({ shortName: 'uit' });
  assert.equal(dup.status, 409);
  assert.ok(dup.json.fieldErrors.shortName);
  assert.equal((await create({ emailDomains: [] })).status, 400);
  assert.equal((await create({ shortName: 'có dấu' })).status, 400);
  assert.equal(await prisma.university.count({ where: { name: { startsWith: 'Trường không tạo được' } } }), 0);

  // Sửa tên miền của trường có sẵn cũng theo luật này
  assert.equal((await admin('PATCH', `/admin/universities/${uni.id}`, { emailDomains: ['gmail.com'] })).status, 400);
  assert.equal((await admin('PATCH', `/admin/universities/${uni.id}`, { emailDomains: ['hcmut.edu.vn'] })).status, 409);
  assert.equal((await admin('PATCH', `/admin/universities/${uni.id}`, { emailDomains: uni.emailDomains })).status, 200, 'giữ đuôi của chính mình');
});

test('AC-F14b-11: đổi tên ngành thì sinh viên cũ giữ tên cũ, người mới chỉ thấy tên mới', async () => {
  const uni = await newUniversity('B');
  const old = await addMajor(uni.id, 'Hệ thống  thông tin');
  assert.equal(old.name, 'Hệ thống thông tin', 'gộp khoảng trắng thừa');
  const an = await student('nganhcu', uni.id, old.id);

  const renamed = await admin('PATCH', `/admin/majors/${old.id}`, { name: 'Hệ thống thông tin quản lý' });
  assert.equal(renamed.status, 200, renamed.text);
  assert.notEqual(renamed.json.id, old.id);
  assert.equal((await an.call('GET', '/profiles/me')).json.major.name, 'Hệ thống thông tin');
  assert.deepEqual(await open(uni.id), ['Hệ thống thông tin quản lý']);
  assert.deepEqual((await all(uni.id)).map((m) => [m.name, m.archived ?? false]), [
    ['Hệ thống thông tin', true],
    ['Hệ thống thông tin quản lý', false],
  ]);

  // Ngành chưa ai dùng thì sửa thẳng, không sinh thêm ngành
  const direct = await admin('PATCH', `/admin/majors/${renamed.json.id}`, { name: 'HTTT quản lý' });
  assert.equal(direct.json.id, renamed.json.id);
  // Đổi về tên cũ: mở lại đúng ngành cũ, không có hai ngành trùng tên
  const reopened = await admin('POST', `/admin/universities/${uni.id}/majors`, { name: 'Hệ thống thông tin' });
  assert.equal(reopened.json.id, old.id);
});

test('AC-F14b-12: xóa ngành, thêm trùng tên, quyền', async () => {
  const uni = await newUniversity('C');
  const used = await addMajor(uni.id, 'Báo chí');
  const user = await student('nganhxoa', uni.id, used.id);
  const last = await admin('DELETE', `/admin/majors/${used.id}`);
  assert.equal(last.status, 409);
  assert.equal(last.json.code, 'LAST_MAJOR');
  const dup = await admin('POST', `/admin/universities/${uni.id}/majors`, { name: 'báo chí' });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, 'MAJOR_EXISTS');

  const unused = await addMajor(uni.id, 'Tâm lý học');
  assert.equal((await admin('PATCH', `/admin/majors/${unused.id}`, { name: 'BÁO CHÍ' })).status, 409);
  assert.equal((await admin('DELETE', `/admin/majors/${used.id}`)).status, 204);
  assert.deepEqual(await open(uni.id), ['Tâm lý học']);
  assert.equal((await user.call('GET', '/profiles/me')).json.major.name, 'Báo chí');
  const list = (await admin('GET', `/admin/universities/${uni.id}/majors`)).json;
  assert.deepEqual(list.map((m: { name: string; studentCount: number; archived: boolean }) => [m.name, m.studentCount, m.archived]), [
    ['Tâm lý học', 0, false],
    ['Báo chí', 1, true],
  ]);
  const extra = await addMajor(uni.id, 'Ngôn ngữ Anh');
  assert.equal((await admin('DELETE', `/admin/majors/${extra.id}`)).status, 204);
  assert.equal(await prisma.major.count({ where: { id: extra.id } }), 0, 'chưa ai dùng thì xóa hẳn');

  for (const [method, path] of [
    ['GET', '/admin/universities'], ['POST', '/admin/universities'], ['GET', `/admin/universities/${uni.id}/majors`],
    ['POST', `/admin/universities/${uni.id}/majors`], ['PATCH', `/admin/majors/${used.id}`], ['DELETE', `/admin/majors/${used.id}`],
  ]) {
    assert.equal((await user.call(method, path, method === 'GET' ? undefined : {})).status, 403, `${method} ${path}`);
  }
});

test('AC-F14b-13, 14: ngành đã ẩn chỉ giữ được, không chọn mới được, kể cả khi đăng bài', async () => {
  const uni = await newUniversity('D');
  const old = await addMajor(uni.id, 'Ngành cũ');
  const an = await student('giunganh', uni.id, old.id);
  const group = (majorId: string | null) => ({
    type: 'FIND_STUDY_GROUP', content: `Tìm nhóm ${RUN}`, tags: [],
    studyGroup: {
      universityId: uni.id, majorId, newSubjectName: `Môn ${RUN}`, academicYear: '2026-2027', semester: 'HK1',
      classBased: false, goal: 'Ôn thi', schedule: 'T3', learningMode: 'ONLINE', maxMembers: 4,
    },
  });
  const before = await an.call('POST', '/posts', group(old.id));
  assert.equal(before.status, 201, before.text);
  await admin('PATCH', `/admin/majors/${old.id}`, { name: 'Ngành mới' });

  const saved = await an.call('PATCH', '/profiles/me', { bio: 'Giới thiệu', majorId: old.id });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.major.name, 'Ngành cũ');
  const blocked = await an.call('POST', '/posts', group(old.id));
  assert.equal(blocked.status, 400, 'bài mới không dùng được ngành đã ẩn, kể cả ngành của mình');
  assert.ok(blocked.json.fieldErrors['studyGroup.majorId']);
  const edited = await an.call('PATCH', `/posts/${before.json.id}/recruitment`, { studyGroup: { ...group(old.id).studyGroup, goal: 'Làm đồ án' } });
  assert.equal(edited.status, 200, edited.text);

  const other = await signUp('nguoikhac', 'hcmute');
  await prisma.user.update({ where: { id: other.id }, data: { universityId: uni.id } });
  const picked = await other.call('PATCH', '/profiles/me', { majorId: old.id });
  assert.equal(picked.status, 400);
  assert.ok(picked.json.fieldErrors.majorId);
});

test('AC-F14b-15: lọc theo ngành cũ ra đúng người của ngành cũ', async () => {
  const uni = await newUniversity('E');
  const old = await addMajor(uni.id, 'Khóa trước');
  const an = await student('locnganh', uni.id, old.id);
  const next = (await admin('PATCH', `/admin/majors/${old.id}`, { name: 'Khóa sau' })).json;
  const people = async (majorId: string) =>
    ((await an.call('GET', `/search?tab=people&universityId=${uni.id}&majorId=${majorId}`)).json.items as { id: string }[]).map((p) => p.id);
  assert.deepEqual(await people(old.id), [an.id]);
  assert.deepEqual(await people(next.id), []);
});
