import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN, signUp } from './helpers.js';

// Trạng thái trực tuyến, danh sách thành viên, @nhắc tên và cài đặt thông báo theo nhóm.

type User = typeof lan;
type Event = { type: string; payload: Record<string, unknown> };

const sockets: Socket[] = [];
after(() => sockets.forEach((s) => s.disconnect()));

async function newSpace(owner: User, members: User[] = []) {
  const space = await prisma.space.create({
    data: {
      name: `Presence ${RUN}`,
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
  return { socket, events };
}

async function waitFor(check: () => boolean, ms = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) return false;
    await new Promise((r) => setTimeout(r, 25));
  }
  return true;
}

const send = (user: User, channelId: string, body: object) =>
  user.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), ...body });

test('danh sách thành viên: chia trực tuyến / ngoại tuyến, xếp theo vai trò; mở socket thì thành online và báo cho kênh', async () => {
  const { channelId } = await newSpace(lan, [an, binh]);

  const before = await lan.call('GET', `/channels/${channelId}/members`);
  assert.equal(before.status, 200, before.text);
  assert.equal(before.json.onlineCount + before.json.offlineCount, 3);
  assert.ok(before.json.offline.some((m: { id: string }) => m.id === an.id));

  const watcher = await openSocket(lan);
  assert.deepEqual(await watcher.socket.emitWithAck('channel:join', { channelId }), { ok: true });

  const anSocket = await openSocket(an);
  assert.ok(
    await waitFor(() => watcher.events.some((e) => e.type === 'PRESENCE_CHANGED' && e.payload.userId === an.id && e.payload.online === true)),
    'Lan nhận PRESENCE_CHANGED online của An',
  );
  // Mở thêm tab thứ hai không phát lại
  await openSocket(an);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(watcher.events.filter((e) => e.type === 'PRESENCE_CHANGED' && e.payload.userId === an.id).length, 1);

  const now = await lan.call('GET', `/channels/${channelId}/members`);
  const onlineIds = now.json.online.map((m: { id: string }) => m.id);
  assert.ok(onlineIds.includes(an.id) && onlineIds.includes(lan.id));
  assert.equal(now.json.online[0].id, lan.id, 'trưởng nhóm đứng đầu');
  assert.equal(now.json.online[0].role, 'OWNER');
  assert.ok(now.json.offline.some((m: { id: string }) => m.id === binh.id));

  // Người ngoài nhóm không xem được
  assert.equal((await cuong.call('GET', `/channels/${channelId}/members`)).status, 404);
  anSocket.socket.disconnect();
});

test('@nhắc tên: lưu người được nhắc là thành viên, bỏ người ngoài nhóm; trả mentions trong tin', async () => {
  const { channelId } = await newSpace(lan, [an]);
  const res = await send(lan, channelId, { content: '@Test an ơi xem nè', mentionIds: [an.id, cuong.id, lan.id] });
  assert.equal(res.status, 201, res.text);
  assert.deepEqual(res.json.mentions.map((m: { id: string }) => m.id), [an.id]);
});

test('thông báo tin mới: Space mặc định báo mọi tin; chọn "Chỉ khi được nhắc" / tắt tiếng thì lọc; người gửi không nhận', async () => {
  const { spaceId, channelId } = await newSpace(binh, [cuong]);
  const c = await openSocket(cuong);
  const b = await openSocket(binh);
  const groupEvents = (e: Event[]) => e.filter((x) => x.type === 'GROUP_MESSAGE' && x.payload.channelId === channelId);

  await send(binh, channelId, { content: 'Tin thường 1' });
  assert.ok(await waitFor(() => groupEvents(c.events).length === 1), 'Cường nhận tin (mặc định ALL)');
  assert.equal(groupEvents(c.events)[0].payload.excerpt, 'Tin thường 1');
  assert.equal(groupEvents(c.events)[0].payload.kind, 'SPACE');
  assert.equal(groupEvents(b.events).length, 0, 'người gửi không nhận');

  const set = await cuong.call('PUT', `/me/notification-settings/space/${spaceId}`, { level: 'MENTIONS' });
  assert.equal(set.status, 200, set.text);
  assert.equal(set.json.level, 'MENTIONS');
  await send(binh, channelId, { content: 'Tin thường 2' });
  await send(binh, channelId, { content: '@Cường xem', mentionIds: [cuong.id] });
  assert.ok(await waitFor(() => groupEvents(c.events).length === 2));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(groupEvents(c.events).length, 2, 'tin thường không báo, tin nhắc tên có báo');
  assert.equal(groupEvents(c.events)[1].payload.mentioned, true);

  const muted = await cuong.call('PUT', `/me/notification-settings/space/${spaceId}`, { muteFor: 60 });
  assert.ok(new Date(muted.json.mutedUntil).getTime() > Date.now());
  await send(binh, channelId, { content: '@Cường lần nữa', mentionIds: [cuong.id] });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(groupEvents(c.events).length, 2, 'đang tắt tiếng: không báo cả tin nhắc tên');

  const list = await cuong.call('GET', '/me/notification-settings');
  assert.ok(list.json.some((s: { groupId: string; level: string }) => s.groupId === spaceId && s.level === 'MENTIONS'));
  const unmuted = await cuong.call('PUT', `/me/notification-settings/space/${spaceId}`, { muteFor: null });
  assert.equal(unmuted.json.mutedUntil, null);

  // Không phải thành viên / dữ liệu sai
  assert.equal((await an.call('PUT', `/me/notification-settings/space/${spaceId}`, { level: 'ALL' })).status, 404);
  assert.equal((await cuong.call('PUT', `/me/notification-settings/space/${spaceId}`, { level: 'LOUD' })).status, 400);
  assert.equal((await cuong.call('PUT', `/me/notification-settings/team/${spaceId}`, { level: 'ALL' })).status, 400);
});

test('cộng đồng mặc định chỉ báo khi được nhắc tên', async () => {
  const communityId = await newCommunity('Notify');
  assert.equal((await an.call('POST', `/communities/${communityId}/join`)).status < 300, true);
  const channel = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  const a = await openSocket(an);
  const groupEvents = () => a.events.filter((x) => x.type === 'GROUP_MESSAGE' && x.payload.channelId === channel.id);

  await send(lan, channel.id, { content: 'Chào cả nhà' });
  await send(lan, channel.id, { content: '@An ơi', mentionIds: [an.id] });
  assert.ok(await waitFor(() => groupEvents().length === 1));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(groupEvents().length, 1);
  assert.equal(groupEvents()[0].payload.kind, 'COMMUNITY');
  assert.equal(groupEvents()[0].payload.mentioned, true);
});

test('đóng tab cuối: sau thời gian chờ (15 giây) mới báo offline; F5 trong thời gian chờ không báo gì', async () => {
  const dung = await signUp('dung', 'hcmute');
  const { channelId } = await newSpace(an, [dung]);
  const watcher = await openSocket(an);
  assert.deepEqual(await watcher.socket.emitWithAck('channel:join', { channelId }), { ok: true });
  const presence = () => watcher.events.filter((e) => e.type === 'PRESENCE_CHANGED' && e.payload.userId === dung.id);

  const first = await openSocket(dung);
  first.socket.disconnect();
  const reloaded = await openSocket(dung); // F5
  await new Promise((r) => setTimeout(r, 300));
  const seen = presence().length;

  reloaded.socket.disconnect();
  assert.ok(await waitFor(() => presence().some((e) => e.payload.online === false), 17_000), 'nhận offline sau thời gian chờ');
  assert.equal(presence().filter((e) => e.payload.online === false).length, 1);
  assert.ok(seen <= 1, 'F5 không làm báo offline rồi online lại');
});
