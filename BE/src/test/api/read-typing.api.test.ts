import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN, send as request } from './helpers.js';

// F13: đã xem (kênh Space, tin nhắn riêng) và đang gõ.

type User = typeof lan;
type Event = { type: string; payload: Record<string, unknown> };
type Reader = { userId: string; fullName: string; avatarUrl: string | null; messageId: string };

const sockets: Socket[] = [];
after(() => sockets.forEach((s) => s.disconnect()));

async function newSpace(owner: User, members: User[] = []) {
  const space = await prisma.space.create({
    data: {
      name: `Read ${RUN}`,
      ownerId: owner.id,
      members: { create: [{ userId: owner.id, role: 'OWNER' }, ...members.map((m) => ({ userId: m.id }))] },
      channels: { create: { name: 'general', isDefault: true, createdById: owner.id } },
    },
    include: { channels: true },
  });
  return { spaceId: space.id, channelId: space.channels[0].id };
}

async function openSocket(user: User) {
  const socket = connect(API, { transports: ['websocket'], extraHeaders: { cookie: user.cookie }, reconnection: false, forceNew: true });
  sockets.push(socket);
  const events: Event[] = [];
  socket.onAny((type: string, payload: Record<string, unknown>) => events.push({ type, payload }));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return { socket, events, of: (type: string) => events.filter((e) => e.type === type).map((e) => e.payload) };
}

async function joined(user: User, channelId: string) {
  const s = await openSocket(user);
  assert.deepEqual(await s.socket.emitWithAck('channel:join', { channelId }), { ok: true });
  return s;
}

async function waitFor(check: () => boolean, ms = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) return false;
    await new Promise((r) => setTimeout(r, 25));
  }
  return true;
}
const pause = (ms = 200) => new Promise((r) => setTimeout(r, ms));

async function post(user: User, channelId: string, content: string) {
  const res = await user.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), content });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}
const mark = (user: User, channelId: string, messageId: string) => user.call('POST', `/channels/${channelId}/read`, { messageId });
async function reads(user: User, channelId: string) {
  const res = await user.call('GET', `/channels/${channelId}/reads`);
  assert.equal(res.status, 200, res.text);
  return res.json as Reader[];
}

async function openDirect(a: User, b: User) {
  await a.call('POST', `/users/${b.id}/friend-request`);
  await b.call('POST', `/users/${a.id}/friend-request`);
  const res = await a.call('POST', `/users/${b.id}/conversation`);
  assert.equal(res.status, 200, res.text);
  return res.json as { id: string; channelId: string; otherReadAt: string | null };
}

test('AC-F13-05: ai đọc tới tin cuối thì có trong danh sách; người trong kênh nhận CHANNEL_READ', async () => {
  const { channelId } = await newSpace(lan, [an, binh]);
  const last = await post(lan, channelId, 'Tin cuối');
  const watcher = await joined(lan, channelId);

  const res = await mark(an, channelId, last);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json, { channelId, userId: an.id, messageId: last });
  assert.ok(await waitFor(() => watcher.of('CHANNEL_READ').length === 1));
  assert.deepEqual(watcher.of('CHANNEL_READ')[0], res.json);

  const list = await reads(lan, channelId);
  assert.deepEqual(list.map((r) => [r.userId, r.messageId]), [[an.id, last]]);
  assert.deepEqual(Object.keys(list[0]).sort(), ['avatarUrl', 'fullName', 'messageId', 'userId']);

  await mark(binh, channelId, last);
  assert.deepEqual((await reads(lan, channelId)).map((r) => r.userId).sort(), [an.id, binh.id].sort());
});

test('BR-F13-05: mốc chỉ tăng; gửi lại hoặc gửi tin cũ thì giữ nguyên và không phát sự kiện', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const first = await post(lan, channelId, 'Một');
  const second = await post(lan, channelId, 'Hai');
  const watcher = await joined(lan, channelId);

  await mark(an, channelId, first);
  await mark(an, channelId, second);
  const back = await mark(an, channelId, first);
  assert.equal(back.status, 200);
  assert.equal(back.json.messageId, second);
  await mark(an, channelId, second);
  await pause();
  assert.deepEqual(watcher.of('CHANNEL_READ').map((e) => e.messageId), [first, second]);
  assert.deepEqual((await reads(lan, channelId)).map((r) => r.messageId), [second]);
});

test('BR-F13-05: nhiều tab báo cùng lúc thì mốc là tin mới nhất', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const ids: string[] = [];
  for (let i = 0; i < 6; i++) ids.push(await post(senderOf(i), channelId, `Tin ${i}`));
  const results = await Promise.all([...ids].reverse().concat(ids).map((id) => mark(an, channelId, id)));
  assert.ok(results.every((r) => r.status === 200), results.map((r) => r.text).join('\n'));
  assert.deepEqual((await reads(lan, channelId)).map((r) => [r.userId, r.messageId]), [[an.id, ids[5]]]);

  // Chia người gửi để không chạm giới hạn 10 tin / 10 giây (BR-F09-14)
  function senderOf(i: number) {
    return i % 2 ? an : lan;
  }
});

test('BR-F13-07: người bị mời ra biến mất khỏi danh sách và không xem được nữa', async () => {
  const { spaceId, channelId } = await newSpace(lan, [an, binh]);
  const last = await post(lan, channelId, 'Chào');
  await mark(an, channelId, last);
  await mark(binh, channelId, last);
  const kicked = await lan.call('DELETE', `/spaces/${spaceId}/members/${an.id}`);
  assert.ok(kicked.status < 300, kicked.text);
  assert.deepEqual((await reads(lan, channelId)).map((r) => r.userId), [binh.id]);
  assert.equal((await an.call('GET', `/channels/${channelId}/reads`)).status, 404);
  assert.equal((await mark(an, channelId, last)).status, 404);
});

test('đã xem ở kênh: 400, 401, 403, 404', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const other = await newSpace(lan);
  const own = await post(lan, channelId, 'Trong kênh');
  const elsewhere = await post(lan, other.channelId, 'Kênh khác');

  const wrong = await mark(an, channelId, elsewhere);
  assert.equal(wrong.status, 400);
  assert.ok(wrong.json.fieldErrors.messageId);
  assert.equal((await mark(an, channelId, randomUUID())).status, 400);
  assert.equal((await mark(an, channelId, 'abc')).status, 400);
  assert.equal((await an.call('POST', `/channels/${channelId}/read`)).status, 400);

  assert.equal((await request('POST', `/channels/${channelId}/read`, { messageId: own })).status, 401);
  assert.equal((await request('GET', `/channels/${channelId}/reads`)).status, 401);

  assert.equal((await mark(cuong, channelId, own)).status, 404);
  assert.equal((await cuong.call('GET', `/channels/${channelId}/reads`)).status, 404);
  assert.equal((await mark(an, randomUUID(), own)).status, 404);

  const communityId = await newCommunity('Read');
  const community = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  assert.equal((await lan.call('GET', `/channels/${community.id}/reads`)).status, 403);
  assert.equal((await mark(lan, community.id, own)).status, 403);
});

test('AC-F13-04: mở tin nhắn riêng thì người gửi nhận DIRECT_READ và otherReadAt; đọc lại không phát thêm', async () => {
  const { id, channelId, otherReadAt } = await openDirect(an, cuong);
  assert.equal(otherReadAt, null);
  await post(an, channelId, 'Chào Cường');
  const sender = await openSocket(an);

  assert.equal((await cuong.call('POST', `/me/conversations/${id}/read`)).status, 204);
  assert.ok(await waitFor(() => sender.of('DIRECT_READ').length === 1));
  const event = sender.of('DIRECT_READ')[0];
  assert.equal(event.conversationId, id);
  assert.equal(event.userId, cuong.id);
  assert.equal((await an.call('GET', `/me/conversations/${id}`)).json.otherReadAt, event.readAt);
  assert.equal((await cuong.call('GET', `/me/conversations/${id}`)).json.otherReadAt, null, 'An chưa đọc');

  await cuong.call('POST', `/me/conversations/${id}/read`);
  await pause();
  assert.equal(sender.of('DIRECT_READ').length, 1);

  assert.equal((await binh.call('POST', `/me/conversations/${id}/read`)).status, 404);
  assert.equal((await request('POST', `/me/conversations/${id}/read`)).status, 401);
  assert.equal((await lan.call('GET', `/channels/${channelId}/reads`)).status, 404);
  assert.equal((await an.call('GET', `/channels/${channelId}/reads`)).status, 403);
});

test('AC-F13-01/02: người khác trong kênh thấy đang gõ và thôi gõ; chính mình (kể cả tab khác) không nhận', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const typist = await joined(lan, channelId);
  const secondTab = await joined(lan, channelId);
  const watcher = await joined(an, channelId);

  assert.deepEqual(await typist.socket.emitWithAck('typing:start', { channelId }), { ok: true });
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 1, 1000));
  const { fullName } = await prisma.user.findUniqueOrThrow({ where: { id: lan.id }, select: { fullName: true } });
  assert.deepEqual(watcher.of('TYPING')[0], { channelId, userId: lan.id, fullName, typing: true });

  assert.deepEqual(await typist.socket.emitWithAck('typing:stop', { channelId }), { ok: true });
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 2, 1000));
  assert.equal(watcher.of('TYPING')[1].typing, false);
  await pause();
  assert.equal(typist.of('TYPING').length + secondTab.of('TYPING').length, 0);
});

test('AC-F13-01: đang gõ chạy cả ở tin nhắn riêng', async () => {
  const { channelId } = await openDirect(lan, binh);
  const watcher = await joined(binh, channelId);
  const typist = await openSocket(lan);
  assert.deepEqual(await typist.socket.emitWithAck('typing:start', { channelId }), { ok: true });
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 1, 1000));
});

test('AC-F13-03: người ngoài, dữ liệu sai đều nhận lỗi và không ai nhận sự kiện', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const watcher = await joined(lan, channelId);
  const outsider = await openSocket(cuong);

  for (const type of ['typing:start', 'typing:stop']) {
    for (const payload of [{ channelId }, { channelId: 5 }, {}, null, 'abc']) {
      const ack = await outsider.socket.emitWithAck(type, payload);
      assert.equal(ack.ok, false);
      assert.equal(ack.error.code, 'NOT_FOUND');
    }
  }

  // Không có ack, hoặc tham số thừa không phải hàm: server vẫn sống
  outsider.socket.emit('typing:start', { channelId }, 5);
  outsider.socket.emit('typing:start');
  await pause();
  assert.equal(watcher.of('TYPING').length, 0);
  assert.equal((await lan.call('GET', `/channels/${channelId}/reads`)).status, 200);
});

test('AC-F13-01/03: kênh cộng đồng — thành viên gõ thì mọi người thấy; người chỉ xem trước thì bị từ chối', async () => {
  const communityId = await newCommunity('Typing');
  const { id: channelId } = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  await prisma.communityMember.createMany({ data: [an, binh].map((u) => ({ communityId, userId: u.id })), skipDuplicates: true });
  await prisma.communityMember.deleteMany({ where: { communityId, userId: cuong.id } });
  const typist = await joined(an, channelId);
  const watcher = await joined(binh, channelId);
  const visitor = await joined(cuong, channelId); // cộng đồng công khai: chưa tham gia vẫn xem được

  assert.deepEqual(await typist.socket.emitWithAck('typing:start', { channelId }), { ok: true });
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 1, 1000));
  assert.equal(watcher.of('TYPING')[0].userId, an.id);

  const ack = await visitor.socket.emitWithAck('typing:start', { channelId });
  assert.equal(ack.error?.code, 'NOT_FOUND');
  await pause();
  assert.equal(watcher.of('TYPING').length, 1);
});

test('AC-F13-02: đóng tab khi đang gõ thì người khác nhận thôi gõ ngay', async () => {
  const { channelId } = await newSpace(cuong, [an]);
  const watcher = await joined(an, channelId);
  const typist = await joined(cuong, channelId);
  await typist.socket.emitWithAck('typing:start', { channelId });
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 1, 1000));
  typist.socket.disconnect();
  assert.ok(await waitFor(() => watcher.of('TYPING').length === 2, 1000));
  assert.equal(watcher.of('TYPING')[1].typing, false);
  await pause();
  assert.equal(watcher.of('TYPING').length, 2);
});

test('BR-F13-02: gửi "đang gõ" quá 20 lần trong 10 giây thì bị từ chối', async () => {
  const { channelId } = await newSpace(binh, [an]);
  const typist = await joined(binh, channelId);
  const acks = await Promise.all(Array.from({ length: 25 }, () => typist.socket.emitWithAck('typing:start', { channelId })));
  const rejected = acks.filter((a) => !a.ok);
  assert.ok(rejected.length >= 5);
  assert.ok(rejected.every((a) => a.error.code === 'RATE_LIMITED'));
});
