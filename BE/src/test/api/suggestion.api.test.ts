import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { nameKey } from '../../utils/slug.js';
import { newCommunity, RUN, send, signUp } from './helpers.js';

// Tên kỹ năng và môn học riêng của lần chạy này, để gợi ý không lẫn dữ liệu seed hay test khác.
const KEY = `zs${RUN.toString(36)}`;
const SKILL = `${KEY}a`;

type User = Awaited<ReturnType<typeof signUp>>;
type Suggestion = {
  group: { id: string; postId: string; name: string; isMember: boolean; spaceId: string | null };
  score: number;
  fit: string;
  reasons: { type: string; [key: string]: unknown }[];
};

const subject = await prisma.subject.create({
  data: { universityId: 'hcmute', name: `Môn ${KEY}`, nameKey: nameKey(`Môn ${KEY}`), majors: { create: { majorId: 'hcmute_se' } } },
});
after(async () => {
  await prisma.post.deleteMany({ where: { recruitment: { studyGroup: { subjectId: subject.id } } } });
  await prisma.subject.delete({ where: { id: subject.id } });
});

async function suggest(user: User, query = '?limit=20') {
  const res = await user.call('GET', `/suggestions/groups${query}`);
  assert.equal(res.status, 200, res.text);
  return res.json as { items: Suggestion[]; missing: string[] };
}
const postIds = async (user: User) => (await suggest(user)).items.map((i) => i.group.postId);

async function ok(user: User, method: string, path: string, body?: object) {
  const res = await user.call(method, path, body);
  assert.ok(res.status < 300, `${method} ${path}: ${res.status} ${res.text}`);
  return res.json;
}

const setSkills = (user: User, ...names: string[]) =>
  prisma.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, skills: names.map((name) => ({ name, level: 'INTERMEDIATE' })) },
    update: { skills: names.map((name) => ({ name, level: 'INTERMEDIATE' })) },
  });

async function projectPost(owner: User, techStack: string[], extra: object = {}): Promise<string> {
  const post = await ok(owner, 'POST', '/posts', {
    type: 'FIND_TEAMMATE',
    content: `Tìm đồng đội ${KEY}`,
    project: { projectName: `Dự án ${KEY}`, techStack, roles: [{ role: 'Backend', count: 3 }], levels: ['BEGINNER'] },
    ...extra,
  });
  return post.id;
}

async function studyPost(owner: User): Promise<string> {
  const post = await ok(owner, 'POST', '/posts', {
    type: 'FIND_STUDY_GROUP',
    content: `Học nhóm ${KEY}`,
    studyGroup: {
      universityId: 'hcmute', majorId: 'hcmute_se', subjectId: subject.id, academicYear: '2026-2027', semester: 'HK1',
      teacher: 'Nguyễn Văn A', classCode: 'S01', learningMode: 'ONLINE', maxMembers: 3,
    },
  });
  return post.id;
}

test('BR-F16-04: gợi ý kèm lý do, điểm cao trước, bằng điểm thì bài mới hơn trước', async () => {
  const [owner, me] = [await signUp('sgchu', 'hcmute'), await signUp('sgtoi', 'hcmute')];
  await setSkills(me, SKILL.toUpperCase());
  const half = await projectPost(owner, [SKILL, `${KEY}b`]);
  const older = await projectPost(owner, [SKILL]);
  const newer = await projectPost(owner, [SKILL]);
  const none = await projectPost(owner, [`${KEY}b`]);

  const { items, missing } = await suggest(me);
  assert.deepEqual(items.map((i) => i.group.postId), [newer, older, half]);
  assert.ok(!items.some((i) => i.group.postId === none));
  assert.deepEqual(items.map((i) => [i.score, i.fit]), [[100, 'HIGH'], [100, 'HIGH'], [65, 'MEDIUM']]);
  assert.deepEqual(items[2].reasons, [
    { type: 'SKILLS', matched: [SKILL], total: 2 },
    { type: 'LEVEL' },
    { type: 'UNIVERSITY', name: 'HCMUTE' },
  ]);
  assert.equal(items[0].group.isMember, false);
  assert.equal(items[0].group.spaceId, null);
  assert.deepEqual(missing, ['SUBJECTS']);
  assert.deepEqual((await suggest(me, '?limit=1')).items.map((i) => i.group.postId), [newer]);
});

test('AC-F16-05: nhóm học cùng môn, cùng trường được 100, khác trường được 75', async () => {
  const [owner, same, other, noSubject] = [
    await signUp('mhchu', 'hcmute'), await signUp('mhcung', 'hcmute'), await signUp('mhkhac', 'uit'), await signUp('mhkhong', 'hcmute'),
  ];
  await prisma.userSubject.createMany({ data: [same, other].map((u) => ({ userId: u.id, subjectId: subject.id })) });
  await setSkills(noSubject, SKILL);
  const id = await studyPost(owner);

  const mine = (await suggest(same)).items.find((i) => i.group.postId === id);
  assert.equal(mine?.score, 100);
  assert.deepEqual(mine?.reasons, [{ type: 'SUBJECT', name: subject.name }, { type: 'UNIVERSITY', name: 'HCMUTE' }]);
  const theirs = (await suggest(other)).items.find((i) => i.group.postId === id);
  assert.equal(theirs?.score, 75);
  assert.deepEqual(theirs?.reasons, [{ type: 'SUBJECT', name: subject.name }]);
  assert.ok(!(await postIds(noSubject)).includes(id));
});

test('AC-F16-06: bỏ bài của mình, bài đang xin / bị từ chối, đang được mời, đã vào, bị chặn, đã đóng, chủ bị khóa', async () => {
  const [owner, me] = [await signUp('locchu', 'hcmute'), await signUp('loctoi', 'hcmute')];
  const tech = `${KEY}loc`;
  await setSkills(me, tech);
  const id = await projectPost(owner, [tech]);
  const seen = async (postId: string) => (await postIds(me)).includes(postId);
  assert.ok(await seen(id), 'chưa có quan hệ gì thì được gợi ý');

  assert.ok(!(await seen(await projectPost(me, [tech]))), 'bài của mình');

  // Xin vào → rút lại → xin lại → bị từ chối
  await ok(me, 'POST', `/posts/${id}/join-requests`, {});
  assert.ok(!(await seen(id)), 'đang xin vào');
  await ok(me, 'DELETE', `/posts/${id}/join-requests/me`);
  assert.ok(await seen(id), 'đã rút yêu cầu thì gợi ý lại');
  const rejected = await ok(me, 'POST', `/posts/${id}/join-requests`, {});
  await ok(owner, 'POST', `/join-requests/${rejected.id}/reject`);
  assert.ok(!(await seen(id)), 'từng bị từ chối');

  // Được mời → chấp nhận → bị chặn
  const invited = await projectPost(owner, [tech]);
  const invitation = await ok(owner, 'POST', `/posts/${invited}/invitations`, { inviteeId: me.id });
  assert.ok(!(await seen(invited)), 'đang có lời mời');
  await ok(me, 'POST', `/invitations/${invitation.id}/accept`);
  assert.ok(!(await seen(invited)), 'đã là thành viên');
  const space = await prisma.space.findFirstOrThrow({ where: { recruitment: { postId: invited } } });
  await ok(owner, 'POST', `/spaces/${space.id}/members/${me.id}/ban`);
  assert.ok(!(await seen(invited)), 'bị chặn khỏi nhóm');

  const open = await projectPost(owner, [tech]);
  assert.ok(await seen(open));
  await prisma.recruitment.update({ where: { postId: open }, data: { status: 'FULL' } });
  assert.ok(!(await seen(open)), 'đã đủ người');
  await prisma.recruitment.update({ where: { postId: open }, data: { status: 'RECRUITING' } });
  await prisma.user.update({ where: { id: owner.id }, data: { status: 'BANNED' } });
  assert.ok(!(await seen(open)), 'chủ bài bị khóa tài khoản');
});

test('AC-F16-07: bài trong cộng đồng chưa vào thì không xuất hiện, không lộ tên', async () => {
  const [owner, me] = [await signUp('cdchu', 'hcmute'), await signUp('cdtoi', 'hcmute')];
  const tech = `${KEY}cd`;
  await setSkills(me, tech);
  const communityId = await newCommunity('Gợi ý');
  await ok(owner, 'POST', `/communities/${communityId}/join`);
  const id = await projectPost(owner, [tech], { communityId });

  const before = await me.call('GET', '/suggestions/groups');
  assert.deepEqual(before.json.items, []);
  assert.ok(!before.text.includes(KEY));
  await ok(me, 'POST', `/communities/${communityId}/join`);
  assert.deepEqual(await postIds(me), [id]);
});

test('AC-F16-10: hồ sơ trống thì trả missing; limit sai trả 400; chưa đăng nhập trả 401', async () => {
  const me = await signUp('trong', 'hcmute');
  assert.deepEqual(await suggest(me, ''), { items: [], missing: ['SKILLS', 'SUBJECTS'] });
  for (const limit of ['0', '21', '1.5', 'abc']) {
    const res = await me.call('GET', `/suggestions/groups?limit=${limit}`);
    assert.equal(res.status, 400, limit);
    assert.ok(res.json.fieldErrors.limit);
  }
  assert.equal((await send('GET', '/suggestions/groups')).status, 401);
});
