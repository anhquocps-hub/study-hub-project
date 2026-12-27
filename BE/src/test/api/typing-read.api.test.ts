import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// F13: đang gõ và đã xem (specs/F13-typing-read-receipt).

type User = typeof lan;
type Event = { type: string; payload: Record<string, unknown> };

const sockets: Socket[] = [];
after(() => sockets.forEach((s) => s.disconnect()));

async function newSpace(owner: User, members: User[] = []) {
  const space = await prisma.space.create({
    data: {
      name: `F13 ${RUN}`,
      ownerId: owner.id,
      members: { create: [{ userId: owner.id, role: 'OWNER' }, ...members.map((m) => ({ userId: m.id }))] },
      channels: { create: { name: 'general', isDefault: true, createdById: owner.id } },
    },
    include: { channels: true },
  });
  return { spaceId: space.id, channelId: space.channels[0].id };
}

/** Mở socket và vào kênh. */
async function openIn(user: User, channelId: string, join = true) {
  const socket = connect(API, { transports: ['websocket'], extraHeaders: { cookie: user.cookie }, reconnection: false, forceNew: true });
  sockets.push(socket);
  const events: Event[] = [];
  socket.onAny((type: string, payload: Record<string, unknown>) => events.push({ type, payload }));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  if (join) assert.deepEqual(await socket.emitWithAck('channel:join', { channelId }), { ok: true });
  return { socket, of: (type: string) => events.filter((e) => e.type === type).map((e) => e.payload) };
}

async function waitFor(check: () => boolean, ms = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) return false;
    await new Promise((r) => setTimeout(r, 25));
  }
  return true;
}
const settle = () => new Promise((r) => setTimeout(r, 200));

async function send(user: User, channelId: string, content = 'Xin chào') {
  const res = await user.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), content });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

async function openDirect(a: User, b: User) {
  // Hai người cùng mời nhau thì thành bạn bè luôn
  assert.ok((await a.call('POST', `/users/${b.id}/friend-request`)).status < 300);
  assert.ok((await b.call('POST', `/users/${a.id}/friend-request`)).status < 300);
  const res = await a.call('POST', `/users/${b.id}/conversation`);
  assert.equal(res.status, 200, res.text);
  return res.json as { id: string; channelId: string };
}

const read = (user: User, channelId: string, messageId: string) => user.call('POST', `/channels/${channelId}/read`, { messageId });
async function readsOf(user: User, channelId: string) {
  const res = await user.call('GET', `/channels/${channelId}/reads`);
  assert.equal(res.status, 200, res.text);
  return new Map((res.json.items as { user: { id: string }; messageId: string }[]).map((r) => [r.user.id, r.messageId]));
}

test('AC-F13-01: người khác trong kênh thấy đang gõ kèm tên, mọi tab của người gõ thì không', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const a = await openIn(lan, channelId);
  const aOtherTab = await openIn(lan, channelId);
  const b = await openIn(an, channelId);

  assert.deepEqual(await a.socket.emitWithAck('typing:start', { channelId }), { ok: true });
  assert.ok(await waitFor(() => b.of('TYPING').length === 1, 1000));
  const { fullName } = await prisma.user.findUniqueOrThrow({ where: { id: lan.id }, select: { fullName: true } });
  assert.deepEqual(b.of('TYPING')[0], { channelId, userId: lan.id, fullName, typing: true });
  await settle();
  assert.equal(a.of('TYPING').length + aOtherTab.of('TYPING').length, 0);
});

test('AC-F13-02: ngừng gõ, rời kênh hoặc ngắt kết nối đều báo typing = false', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const b = await openIn(an, channelId);
  const last = () => b.of('TYPING').at(-1)?.typing;

  const a = await openIn(lan, channelId);
  await a.socket.emitWithAck('typing:start', { channelId });
  assert.ok(await waitFor(() => last() === true));
  await a.socket.emitWithAck('typing:stop', { channelId });
  assert.ok(await waitFor(() => last() === false), 'typing:stop');

  await a.socket.emitWithAck('typing:start', { channelId });
  assert.ok(await waitFor(() => last() === true));
  await a.socket.emitWithAck('channel:leave', { channelId });
  assert.ok(await waitFor(() => last() === false), 'channel:leave');

  await a.socket.emitWithAck('channel:join', { channelId });
  await a.socket.emitWithAck('typing:start', { channelId });
  assert.ok(await waitFor(() => last() === true));
  a.socket.disconnect();
  assert.ok(await waitFor(() => last() === false), 'ngắt kết nối');
});

test('AC-F13-02: start rồi stop ngay lập tức thì không kẹt ở trạng thái đang gõ', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const a = await openIn(lan, channelId);
  const b = await openIn(an, channelId);
  a.socket.emit('typing:start', { channelId });
  a.socket.emit('typing:stop', { channelId });
  await settle();
  assert.notEqual(b.of('TYPING').at(-1)?.typing, true);
});

test('AC-F13-03: người không phải thành viên gửi typing:start thì ack lỗi, không ai nhận được', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const b = await openIn(an, channelId);
  const outsider = await openIn(cuong, channelId, false);
  const ack = await outsider.socket.emitWithAck('typing:start', { channelId });
  assert.equal(ack.ok, false);
  assert.equal(ack.error.code, 'NOT_FOUND');
  assert.equal((await outsider.socket.emitWithAck('typing:start', {})).ok, false);
  await settle();
  assert.equal(b.of('TYPING').length, 0);
});

test('BR-F13-02: xem được kênh nhưng không gửi tin được thì không báo đang gõ', async () => {
  const communityId = await newCommunity('F13 typing');
  const channel = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  const owner = await openIn(lan, channel.id);
  const viewer = await openIn(binh, channel.id);
  assert.equal((await viewer.socket.emitWithAck('typing:start', { channelId: channel.id })).ok, false);
  assert.deepEqual(await owner.socket.emitWithAck('typing:start', { channelId: channel.id }), { ok: true });
  assert.ok(await waitFor(() => viewer.of('TYPING').length === 1), 'cộng đồng có đang gõ');
  assert.equal(owner.of('TYPING').length, 0);
});

test('AC-F13-04: tin nhắn riêng — B đọc thì A nhận CHANNEL_READ ngay; mốc chỉ tăng', async () => {
  const { id, channelId } = await openDirect(lan, an);
  const first = await send(lan, channelId, 'một');
  const second = await send(lan, channelId, 'hai');
  const a = await openIn(lan, channelId);
  assert.equal((await readsOf(lan, channelId)).get(an.id), undefined);

  assert.equal((await read(an, channelId, first)).status, 204);
  assert.ok(await waitFor(() => a.of('CHANNEL_READ').length === 1, 1000));
  const event = a.of('CHANNEL_READ')[0] as { user: { id: string; fullName: string }; messageId: string };
  assert.equal(event.user.id, an.id);
  assert.ok(event.user.fullName);
  assert.equal(event.messageId, first);
  // Đọc tin đầu không làm tin thứ hai thành đã đọc
  assert.equal((await an.call('GET', `/me/conversations/${id}`)).json.unread, true);

  assert.equal((await read(an, channelId, second)).status, 204);
  assert.equal((await an.call('GET', `/me/conversations/${id}`)).json.unread, false);
  assert.equal((await read(an, channelId, first)).status, 204);
  assert.equal((await readsOf(lan, channelId)).get(an.id), second);
  await settle();
  assert.equal(a.of('CHANNEL_READ').length, 2, 'mốc không đổi thì không phát lại');

  // Endpoint cũ vẫn dùng được và cũng báo đã xem
  const third = await send(lan, channelId, 'ba');
  assert.equal((await an.call('POST', `/me/conversations/${id}/read`)).status, 204);
  assert.ok(await waitFor(() => (a.of('CHANNEL_READ').at(-1) as { messageId?: string }).messageId === third));
});

test('BR-F13-05: người ngoài nhận 404; tin của kênh khác hoặc mã sai nhận 400', async () => {
  const { channelId } = await openDirect(lan, binh);
  const messageId = await send(lan, channelId);
  const other = await newSpace(lan);
  const foreign = await send(lan, other.channelId);
  assert.equal((await read(cuong, channelId, messageId)).status, 404);
  assert.equal((await cuong.call('GET', `/channels/${channelId}/reads`)).status, 404);
  assert.equal((await read(binh, channelId, foreign)).status, 400);
  assert.equal((await read(binh, channelId, 'sai')).status, 400);
});

test('AC-F13-05: kênh Space — reads chỉ có người đã đọc; người đọc sau xuất hiện qua CHANNEL_READ', async () => {
  const { channelId } = await newSpace(lan, [an, binh]);
  const first = await send(lan, channelId, 'một');
  const last = await send(lan, channelId, 'hai');
  const a = await openIn(lan, channelId);

  assert.equal((await read(an, channelId, last)).status, 204);
  assert.deepEqual([...(await readsOf(lan, channelId))], [[an.id, last]]);
  assert.equal((await read(binh, channelId, last)).status, 204);
  assert.ok(await waitFor(() => a.of('CHANNEL_READ').some((e) => (e.user as { id: string }).id === binh.id && e.messageId === last)));

  // Mốc chỉ tăng, kể cả khi nhiều tab báo cùng lúc
  await Promise.all([first, last, first].map((id) => read(an, channelId, id)));
  assert.equal((await readsOf(lan, channelId)).get(an.id), last);
  await settle();
  assert.equal(a.of('CHANNEL_READ').length, 2);
});

test('BR-F13-07: người bị mời ra khỏi Space biến mất khỏi danh sách đã xem', async () => {
  const { spaceId, channelId } = await newSpace(lan, [an]);
  const last = await send(lan, channelId);
  assert.equal((await read(an, channelId, last)).status, 204);
  const a = await openIn(lan, channelId);
  const kicked = await openIn(an, channelId);
  const res = await lan.call('DELETE', `/spaces/${spaceId}/members/${an.id}`);
  assert.ok(res.status < 300, res.text);
  assert.ok(await waitFor(() => a.of('CHANNEL_READ').length === 1));
  assert.deepEqual(a.of('CHANNEL_READ')[0], { channelId, user: { id: an.id }, messageId: null });
  assert.equal((await readsOf(lan, channelId)).size, 0);
  assert.equal(kicked.of('CHANNEL_READ').length, 0);
  assert.equal((await read(an, channelId, last)).status, 404);
});

test('Q-F13-02: kênh cộng đồng không có đã xem', async () => {
  const communityId = await newCommunity('F13 read');
  const channel = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  const messageId = await send(lan, channel.id);
  assert.equal((await read(lan, channel.id, messageId)).status, 400);
  assert.equal((await readsOf(lan, channel.id)).size, 0);
});
