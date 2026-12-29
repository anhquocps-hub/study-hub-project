import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// Từ khóa riêng của lần chạy này, để kết quả không lẫn dữ liệu seed hay lần chạy trước.
const KEY = `zq${RUN.toString(36)}`;

type User = typeof lan;
type Page = { items: { id: string; [key: string]: unknown }[]; nextCursor: string | null; counts: Record<string, number> };

async function search(user: User, params: Record<string, string>) {
  const res = await user.call('GET', `/search?${new URLSearchParams(params)}`);
  assert.equal(res.status, 200, res.text);
  return res.json as Page;
}

const ids = (page: Page) => page.items.map((i) => i.id);

async function post(user: User, body: object) {
  const res = await user.call('POST', '/posts', { type: 'GENERAL', ...body });
  assert.equal(res.status, 201, res.text);
  return res.json as { id: string; recruitment: { id: string } | null };
}

async function subjectId(code: string) {
  const res = await lan.call('GET', '/subjects?universityId=hcmute&majorId=hcmute_se');
  return (res.json as { id: string; code: string | null }[]).find((s) => s.code === code)!.id;
}

const studyGroup = async (extra: object = {}) => ({
  type: 'FIND_STUDY_GROUP',
  content: `Ôn thi cuối kỳ ${KEY}`,
  studyGroup: {
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    subjectId: await subjectId('IT204'),
    academicYear: '2026-2027',
    semester: 'HK1',
    teacher: 'Nguyễn Thị Ánh',
    classCode: 'DB01',
    learningMode: 'ONLINE',
    maxMembers: 3,
    ...extra,
  },
});

test('AC-F06-01/02: từ khóa không phân biệt hoa thường, có dấu hay không dấu; mọi từ phải có mặt', async () => {
  const p = await post(lan, { content: `Chia sẻ tài liệu Cơ sở dữ liệu nâng cao ${KEY}`, tags: ['ReactJS'] });
  for (const q of [`co so du lieu ${KEY}`, `CƠ SỞ ${KEY}`, `reactjs ${KEY}`, `nâng cao ${KEY.toUpperCase()}`]) {
    assert.deepEqual(ids(await search(an, { q })), [p.id], q);
  }
  assert.deepEqual(ids(await search(an, { q: `co so khong-co-tu-nay ${KEY}` })), []);
});

test('AC-F06-03: bài nhóm học lọc đúng môn, lớp, giảng viên (không dấu), học kỳ, trạng thái', async () => {
  const p = await post(lan, await studyGroup());
  const other = await post(lan, await studyGroup({ classCode: 'DB02', teacher: 'Trần Văn Bình', semester: 'HK2' }));
  const match = async (params: Record<string, string>) => ids(await search(an, { q: KEY, ...params }));

  assert.deepEqual((await match({ subject: 'co so du lieu' })).sort(), [p.id, other.id].sort());
  assert.deepEqual((await match({ subject: 'IT204' })).length, 2);
  assert.deepEqual(await match({ classCode: 'db01' }), [p.id]);
  assert.deepEqual(await match({ lecturer: 'nguyen thi anh' }), [p.id]);
  assert.deepEqual(await match({ term: '2026-2027:HK2' }), [other.id]);
  assert.deepEqual(await match({ term: '2026-2027:HK1', status: 'RECRUITING', postType: 'FIND_STUDY_GROUP' }), [p.id]);
  assert.deepEqual(await match({ status: 'CLOSED' }), []);
  assert.deepEqual(await match({ universityId: 'uit', subject: 'IT204' }), []);
});

test('AC-F06-04: bài tìm teammate lọc theo công nghệ, vai trò, trình độ', async () => {
  const p = await post(lan, {
    type: 'FIND_TEAMMATE',
    content: `Cần người làm đồ án ${KEY}`,
    project: { projectName: `Expense ${KEY}`, techStack: ['React', 'Node.js'], roles: [{ role: 'Frontend', count: 1 }], levels: ['BEGINNER'] },
  });
  const match = async (params: Record<string, string>) => ids(await search(an, { q: KEY, ...params }));
  assert.deepEqual(await match({ technology: 'react' }), [p.id]);
  assert.deepEqual(await match({ technology: 'node.js', role: 'FRONTEND', level: 'BEGINNER' }), [p.id]);
  assert.deepEqual(await match({ technology: 'reac' }), [], 'kỹ năng so trọn tên, không so một phần');
  assert.deepEqual(await match({ role: 'BACKEND' }), []);
  assert.deepEqual(await match({ level: 'ADVANCED' }), []);
});

test('AC-F06-05: phân trang không lặp và không sót; counts đếm cả 4 tab', async () => {
  const created = [];
  for (let i = 0; i < 5; i++) created.push((await post(lan, { content: `Bài phân trang ${i} ${KEY}pg` })).id);
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page: Page = await search(an, { q: `${KEY}pg`, limit: '2', ...(cursor ? { cursor } : {}) });
    assert.equal(page.counts.posts, 5);
    assert.ok(page.items.length <= 2);
    seen.push(...ids(page));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, created.reverse(), 'mới nhất trước, đủ 5 bài, không lặp');
});

test('AC-F06-05b: counts không phụ thuộc tab đang mở — mỗi tab tự áp bộ lọc của mình', async () => {
  const q = `${KEY}ct`;
  await post(lan, { content: `Bài thường ${q}` });
  await post(lan, {
    type: 'FIND_TEAMMATE',
    content: `Tìm Frontend ${q}`,
    project: { projectName: `Counts ${q}`, techStack: ['React'], roles: [{ role: 'Frontend', count: 1 }], levels: ['BEGINNER'] },
  });
  // "role" chỉ áp dụng cho Bài viết / Nhóm; tab Người, Cộng đồng bỏ qua nhưng counts vẫn phải tính theo nó
  const byTab = [];
  for (const tab of ['posts', 'people', 'communities', 'groups']) byTab.push((await search(an, { q, tab, role: 'FRONTEND' })).counts);
  for (const counts of byTab) assert.deepEqual(counts, byTab[0]);
  assert.equal(byTab[0].posts, 1, 'chỉ bài có vai trò Frontend');
  assert.equal((await search(an, { q, tab: 'people' })).counts.posts, 2, 'bỏ bộ lọc thì đếm cả 2 bài');
});

test('AC-F06-06: không trả bài đã xóa, bài trong cộng đồng riêng tư người xem không ở trong', async () => {
  const removed = await post(lan, { content: `Bài sẽ xóa ${KEY}hidden` });
  assert.equal((await lan.call('DELETE', `/posts/${removed.id}`)).status, 204);
  const communityId = await newCommunity(`Riêng tư ${KEY}`, { visibility: 'PRIVATE' });
  const secret = await post(lan, { content: `Bài riêng tư ${KEY}hidden`, communityId });

  const outsider = await search(an, { q: `${KEY}hidden` });
  assert.deepEqual(ids(outsider), []);
  assert.equal(outsider.counts.posts, 0);
  assert.deepEqual(ids(await search(lan, { q: `${KEY}hidden` })), [secret.id]);
});

test('AC-F06-07: tìm người theo tên / kỹ năng; sửa hồ sơ thì kết quả cập nhật ngay', async () => {
  const before = await search(an, { tab: 'people', q: `${KEY}skill` });
  assert.deepEqual(ids(before), []);

  const res = await cuong.call('PATCH', '/profiles/me', {
    bio: `Thích làm giao diện ${KEY}skill\nDòng thứ hai`,
    skills: [{ name: 'React', level: 'ADVANCED' }, { name: 'Figma', level: 'BEGINNER' }],
  });
  assert.equal(res.status, 200, res.text);

  const found = await search(an, { tab: 'people', q: `${KEY}skill`, skill: 'react' });
  assert.deepEqual(ids(found), [cuong.id]);
  const person = found.items[0]!;
  assert.deepEqual(person.skills, ['React', 'Figma']);
  assert.equal(person.headline, `Thích làm giao diện ${KEY}skill`);
  assert.equal(person.university, 'HCMUTE');
  assert.ok(!('email' in person), 'không lộ email');

  assert.deepEqual(ids(await search(an, { tab: 'people', q: `${KEY}skill`, skill: 'react', level: 'ADVANCED' })), [cuong.id]);
  assert.deepEqual(ids(await search(an, { tab: 'people', q: `${KEY}skill`, skill: 'react', level: 'BEGINNER' })), []);
  assert.deepEqual(ids(await search(an, { tab: 'people', q: `${KEY}skill`, universityId: 'uit' })), []);
  // Tên người dùng test có RUN: tìm theo tên không dấu
  const byName = await search(an, { tab: 'people', q: `test cuong ${RUN}` });
  assert.deepEqual(ids(byName), [cuong.id]);
});

test('AC-F06-08: tìm cộng đồng không dấu, chỉ cộng đồng đang hoạt động', async () => {
  const id = await newCommunity(`Học Máy Ứng Dụng ${KEY}`, { description: 'Thảo luận Machine Learning' });
  const page = await search(an, { tab: 'communities', q: `hoc may ung dung ${KEY}` });
  assert.deepEqual(ids(page), [id]);
  assert.equal(page.items[0]!.membership, 'NONE');

  assert.equal((await lan.call('DELETE', `/communities/${id}`)).status, 204);
  assert.deepEqual(ids(await search(an, { tab: 'communities', q: `hoc may ung dung ${KEY}` })), []);
});

test('AC-F06-09: tab Nhóm — số chỗ, trạng thái; chỉ thành viên thấy Space', async () => {
  const p = await post(lan, await studyGroup({ classCode: `G${RUN}` }));
  const asked = await an.call('POST', `/posts/${p.id}/join-requests`, { message: 'Cho mình vào với' });
  assert.equal(asked.status, 201, asked.text);
  assert.equal((await lan.call('POST', `/join-requests/${asked.json.id}/accept`)).status, 200);

  const forMember = await search(an, { tab: 'groups', classCode: `G${RUN}` });
  assert.equal(forMember.items.length, 1);
  const g = forMember.items[0]!;
  assert.equal(g.id, p.recruitment!.id);
  assert.equal(g.postId, p.id);
  assert.equal(g.kind, 'STUDY');
  assert.equal(g.name, `Cơ sở dữ liệu · G${RUN}`);
  assert.equal(g.memberCount, 2); // 1 bạn được nhận + trưởng nhóm
  assert.equal(g.maxMembers, 4);
  assert.equal(g.isMember, true);
  assert.ok(g.spaceId);

  const outsider = (await search(binh, { tab: 'groups', classCode: `G${RUN}` })).items[0]!;
  assert.equal(outsider.isMember, false);
  assert.equal(outsider.spaceId, null);
  // Bài thường không phải nhóm
  assert.equal((await search(an, { tab: 'groups', q: `${KEY}pg` })).items.length, 0);
});

test('AC-F06-10: tham số sai → 400; chưa đăng nhập → 401', async () => {
  assert.equal((await an.call('GET', '/search?term=HK1')).status, 400);
  assert.equal((await an.call('GET', '/search?tab=khac')).status, 400);
  assert.equal((await an.call('GET', '/search?cursor=khong-hop-le')).status, 400);
  const res = await fetch(`${process.env.API_URL ?? 'http://localhost:3000'}/search?q=react`);
  assert.equal(res.status, 401);
});
