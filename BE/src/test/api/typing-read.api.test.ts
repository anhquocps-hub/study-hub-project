import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// F13: đang gõ (specs/F13-typing-read-receipt).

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
