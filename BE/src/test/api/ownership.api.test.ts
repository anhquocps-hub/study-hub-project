import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN, send, signUp } from './helpers.js';

// F15 — chuyển quyền chủ cộng đồng và chủ Space tự tạo.

type User = typeof lan;
let adminCookie = '';
const sockets: Socket[] = [];

before(async () => {
  const res = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
  assert.equal(res.status, 200, res.text);
  adminCookie = res.cookies.map((c) => c.split(';')[0]).join('; ');
});
after(() => sockets.forEach((s) => s.disconnect()));

const transfer = (user: User, path: string, to: string) => user.call('POST', `${path}/transfer-ownership`, { userId: to });

async function waitUntil<T>(read: () => Promise<T | undefined> | T | undefined, ms = 3000) {
  const until = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value !== undefined || Date.now() > until) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Mở socket, gom sự kiện GROUP_ROLE_CHANGED (không vào kênh nào, giống người chỉ mở tab Thành viên). */
async function listenRoles(user: User) {
  const socket = connect(API, { transports: ['websocket'], extraHeaders: { cookie: user.cookie }, reconnection: false, forceNew: true });
  sockets.push(socket);
  const received: { groupType: string; groupId: string }[] = [];
  socket.on('GROUP_ROLE_CHANGED', (payload) => received.push(payload));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return received;
}

const notice = (user: User, match: { communityId?: string; spaceId?: string }) =>
  waitUntil(async () => {
    const items = (await user.call('GET', '/me/notifications')).json.items as { type: string; communityId: string | null; spaceId: string | null; actor: { id: string }; groupName: string }[];
    return items.find(
      (n) =>
        n.type === 'OWNERSHIP_TRANSFERRED' &&
        (match.communityId ? n.communityId === match.communityId : n.spaceId === match.spaceId),
    );
  });

const communityOwners = async (id: string) =>
  (await prisma.communityMember.findMany({ where: { communityId: id, role: 'OWNER' }, select: { userId: true } })).map((m) => m.userId);

async function communityWith(name: string, ...users: User[]) {
  const id = await newCommunity(name);
  for (const u of users) assert.equal((await u.call('POST', `/communities/${id}/join`)).status, 200);
  return id;
}

/** Space tự tạo của `owner`, thêm thẳng thành viên bằng Prisma (luồng mời đã có test riêng). */
async function spaceWith(owner: User, ...users: User[]) {
  const res = await owner.call('POST', '/spaces', { name: `Nhóm chuyển quyền ${RUN}` });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.origin, 'STANDALONE');
  await prisma.spaceMember.createMany({
    data: users.map((u) => ({ spaceId: res.json.id as string, userId: u.id, joinedVia: 'INVITE' as const })),
  });
  return res.json.id as string;
}

test('AC-F15-01: chủ chuyển quyền cộng đồng — người nhận là OWNER, chủ cũ là MODERATOR, đúng 1 OWNER, có thông báo', async () => {
  const id = await communityWith('Chuyen', an);
  const res = await transfer(lan, `/communities/${id}`, an.id);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json, { members: [{ id: an.id, role: 'OWNER' }, { id: lan.id, role: 'MODERATOR' }] });

  assert.deepEqual(await communityOwners(id), [an.id]);
  assert.equal((await an.call('GET', `/communities/${id}`)).json.myRole, 'OWNER');
  assert.equal((await lan.call('GET', `/communities/${id}`)).json.myRole, 'MODERATOR');
  // BR-F15-04: người tạo giữ nguyên
  assert.equal((await prisma.community.findUniqueOrThrow({ where: { id } })).createdById, lan.id);

  const told = await notice(an, { communityId: id });
  assert.ok(told, 'người nhận có thông báo OWNERSHIP_TRANSFERRED');
  assert.equal(told.actor.id, lan.id);
  assert.match(told.groupName, /Chuyen/);
});

test('AC-F15-02: điều hành viên / thành viên / người ngoài nhận 403; người nhận không hợp lệ nhận 400 kèm mã', async () => {
  const id = await communityWith('Quyen', an, cuong);
  const path = `/communities/${id}`;
  await lan.call('PATCH', `${path}/members/${an.id}`, { role: 'MODERATOR' });
  for (const u of [an, cuong, binh]) assert.equal((await transfer(u, path, cuong.id)).status, 403);

  const fails = async (to: string, code: string) => {
    const res = await transfer(lan, path, to);
    assert.equal(res.status, 400, res.text);
    assert.equal(res.json.code, code);
  };
  await fails(binh.id, 'NOT_MEMBER');
  await fails(lan.id, 'ALREADY_OWNER');
  await lan.call('POST', `${path}/members/${cuong.id}/ban`);
  await fails(cuong.id, 'USER_BANNED');

  const locked = await signUp('khoa', 'hcmute');
  await locked.call('POST', `${path}/join`);
  await prisma.user.update({ where: { id: locked.id }, data: { status: 'BANNED' } });
  await fails(locked.id, 'USER_BANNED');
  // Khóa tạm thời đã hết hạn thì coi như không khóa (BR-F12-16)
  await prisma.user.update({ where: { id: locked.id }, data: { bannedUntil: new Date(Date.now() - 1000) } });
  assert.equal((await transfer(lan, path, locked.id)).status, 200);

  assert.equal((await transfer(lan, path, 'khong-phai-uuid')).status, 400);
  assert.equal((await transfer(lan, `/communities/${crypto.randomUUID()}`, an.id)).status, 404);
  assert.equal((await send('POST', `${path}/transfer-ownership`, { userId: an.id })).status, 401);
});

test('AC-F15-02: người đang chờ duyệt chưa phải thành viên', async () => {
  const id = await newCommunity('Cho duyet', { visibility: 'PRIVATE' });
  await an.call('POST', `/communities/${id}/join`);
  const res = await transfer(lan, `/communities/${id}`, an.id);
  assert.equal(res.status, 400);
  assert.equal(res.json.code, 'NOT_MEMBER');
  assert.deepEqual(await communityOwners(id), [lan.id]);
});

test('AC-F15-03: hai yêu cầu chuyển cùng lúc — chỉ một thành công, luôn đúng 1 OWNER', async () => {
  for (let i = 0; i < 5; i += 1) {
    const id = await communityWith(`Song song ${i}`, an, cuong);
    const both = await Promise.all([an, cuong].map((u) => transfer(lan, `/communities/${id}`, u.id)));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 403]);
    const winner = both[0].status === 200 ? an : cuong;
    assert.deepEqual(await communityOwners(id), [winner.id]);
  }
  const space = await spaceWith(lan, an, cuong);
  const both = await Promise.all([an, cuong].map((u) => transfer(lan, `/spaces/${space}`, u.id)));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 403]);
  const row = await prisma.space.findUniqueOrThrow({ where: { id: space }, include: { members: { where: { role: 'OWNER' } } } });
  assert.deepEqual(row.members.map((m) => m.userId), [row.ownerId]);
});

test('AC-F15-03: người nhận rời nhóm đúng lúc được trao quyền — nhóm vẫn còn đúng 1 OWNER', async () => {
  for (let i = 0; i < 8; i += 1) {
    const id = await communityWith(`Roi luc trao ${i}`, an);
    const [moved, left] = await Promise.all([
      transfer(lan, `/communities/${id}`, an.id),
      an.call('DELETE', `/communities/${id}/membership`),
    ]);
    assert.ok([200, 400].includes(moved.status), moved.text);
    assert.ok([200, 400, 409].includes(left.status), left.text);
    assert.deepEqual(await communityOwners(id), [moved.status === 200 ? an.id : lan.id]);
  }
});

test('AC-F15-04: trước khi chuyển chủ rời thì 400, chuyển xong rời được', async () => {
  const id = await communityWith('Roi', an);
  assert.equal((await lan.call('DELETE', `/communities/${id}/membership`)).status, 400);
  assert.equal((await transfer(lan, `/communities/${id}`, an.id)).status, 200);
  const left = await lan.call('DELETE', `/communities/${id}/membership`);
  assert.equal(left.status, 200, left.text);
  assert.equal(left.json.membership, 'NONE');

  const space = await spaceWith(lan, an);
  assert.equal((await lan.call('DELETE', `/spaces/${space}/membership`)).status, 400);
  assert.equal((await transfer(lan, `/spaces/${space}`, an.id)).status, 200);
  assert.equal((await lan.call('DELETE', `/spaces/${space}/membership`)).status, 204);
});

test('AC-F15-05: Space tự tạo — owner_id đổi, chủ mới quản lý được, chủ cũ mất quyền của chủ', async () => {
  const id = await spaceWith(lan, an, cuong);
  assert.equal((await transfer(an, `/spaces/${id}`, an.id)).status, 403, 'thành viên thường');
  assert.equal((await transfer(binh, `/spaces/${id}`, an.id)).status, 403, 'người ngoài');
  const res = await transfer(lan, `/spaces/${id}`, an.id);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json.members, [{ id: an.id, role: 'OWNER' }, { id: lan.id, role: 'MODERATOR' }]);
  assert.equal((await prisma.space.findUniqueOrThrow({ where: { id } })).ownerId, an.id);
  assert.ok(await notice(an, { spaceId: id }));

  assert.equal((await an.call('POST', `/spaces/${id}/channels`, { name: 'kenh-moi' })).status, 201);
  assert.equal((await an.call('POST', `/spaces/${id}/invite-links`, { expiresIn: '1d' })).status, 201);
  assert.equal((await lan.call('PATCH', `/spaces/${id}`, { description: 'x' })).status, 403);
  assert.equal((await lan.call('POST', `/spaces/${id}/close`)).status, 403);
  assert.equal((await an.call('DELETE', `/spaces/${id}/members/${cuong.id}`)).status, 204);
  assert.equal((await an.call('PATCH', `/spaces/${id}`, { description: 'Chủ mới' })).status, 200);

  await an.call('POST', `/spaces/${id}/close`);
  assert.equal((await transfer(an, `/spaces/${id}`, lan.id)).status, 400, 'nhóm đã đóng');
});

test('Q-F15-01: Space sinh từ bài tuyển chưa chuyển quyền được', async () => {
  const post = await lan.call('POST', '/posts', {
    type: 'FIND_TEAMMATE',
    content: 'Nhóm mình cần thêm người làm đồ án cuối kỳ nhé.',
    project: { projectName: `Đồ án ${RUN}`, techStack: ['React'], roles: [{ role: 'Frontend', count: 2 }], levels: ['BEGINNER'], duration: '2 tháng' },
  });
  assert.equal(post.status, 201, post.text);
  const asked = await an.call('POST', `/posts/${post.json.id}/join-requests`, {});
  assert.equal(asked.status, 201, asked.text);
  const accepted = await lan.call('POST', `/join-requests/${asked.json.id}/accept`);
  assert.equal(accepted.status, 200, accepted.text);
  const id = (await prisma.space.findFirstOrThrow({ where: { recruitment: { postId: post.json.id } } })).id;

  assert.equal((await lan.call('GET', `/spaces/${id}`)).json.origin, 'RECRUITMENT');
  const res = await transfer(lan, `/spaces/${id}`, an.id);
  assert.equal(res.status, 400, res.text);
  assert.equal(res.json.code, 'RECRUITMENT_SPACE');
});

test('AC-F15-06: chủ bị khóa — Admin chuyển quyền cho điều hành viên; danh sách admin hiện chủ mới', async () => {
  const id = await communityWith('Chu bi khoa', an, cuong);
  await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' });
  assert.equal((await transfer(lan, `/communities/${id}`, cuong.id)).status, 200);
  await prisma.user.update({ where: { id: cuong.id }, data: { status: 'BANNED' } });
  try {
    const res = await send('POST', `/communities/${id}/transfer-ownership`, { userId: an.id }, adminCookie);
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(await communityOwners(id), [an.id]);
    const list = await send('GET', `/admin/communities?q=${encodeURIComponent(`Chu bi khoa ${RUN}`)}`, undefined, adminCookie);
    const row = list.json.items.find((c: { id: string }) => c.id === id);
    assert.equal(row.owner.id, an.id);
    assert.equal(row.createdBy.id, lan.id);
  } finally {
    await prisma.user.update({ where: { id: cuong.id }, data: { status: 'ACTIVE' } });
  }
});

test('AC-F15-07: mọi thành viên đang mở trang nhận GROUP_ROLE_CHANGED một lần, người ngoài thì không', async () => {
  const id = await communityWith('Realtime', an, cuong);
  const [owner, receiver, other, outsider] = await Promise.all([lan, an, cuong, binh].map(listenRoles));
  assert.equal((await transfer(lan, `/communities/${id}`, an.id)).status, 200);
  await waitUntil(() => (owner.length && receiver.length && other.length ? true : undefined));
  const event = { groupType: 'COMMUNITY', groupId: id };
  for (const got of [owner, receiver, other]) assert.deepEqual(got, [event]);

  const space = await spaceWith(lan, an);
  assert.equal((await transfer(lan, `/spaces/${space}`, an.id)).status, 200);
  await waitUntil(() => (receiver.length > 1 ? true : undefined));
  assert.deepEqual(receiver[1], { groupType: 'SPACE', groupId: space });
  assert.equal(outsider.length, 0);
});
