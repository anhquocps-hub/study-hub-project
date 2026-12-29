import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { prisma } from '../../db/client.js';
import { an, API, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// F09: specs/F09-realtime-chat. Mỗi test dùng người gửi khác nhau để không chạm giới hạn 10 tin / 10 giây.

type User = typeof lan;
type Event = { type: string; payload: Record<string, unknown> };

const sockets: Socket[] = [];
after(() => sockets.forEach((s) => s.disconnect()));

/** Space tạo thẳng trong DB (F07 đã test luồng tạo); owner + thành viên + kênh #general. */
async function newSpace(owner: User, members: { user: User; role?: 'MEMBER' | 'MODERATOR' }[] = []) {
  const space = await prisma.space.create({
    data: {
      name: `Chat ${RUN}`,
      ownerId: owner.id,
      members: {
        create: [
          { userId: owner.id, role: 'OWNER' },
          ...members.map((m) => ({ userId: m.user.id, role: m.role ?? ('MEMBER' as const) })),
        ],
      },
      channels: { create: { name: 'general', isDefault: true, createdById: owner.id } },
    },
    include: { channels: true },
  });
  return { spaceId: space.id, channelId: space.channels[0].id };
}

async function openSocket(user: User | null) {
  const socket = connect(API, {
    transports: ['websocket'],
    extraHeaders: user ? { cookie: user.cookie } : {},
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  const events: Event[] = [];
  socket.onAny((type: string, payload: Record<string, unknown>) => events.push({ type, payload }));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return { socket, events };
}

async function waitFor(check: () => boolean, ms = 1000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) return false;
    await new Promise((r) => setTimeout(r, 20));
  }
  return true;
}

const sendMsg = (user: User, channelId: string, body: object) =>
  user.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), ...body });

test('AC-F09-01/02/03: gửi tin, người kia nhận realtime trong 1 giây; gửi lại cùng clientId không tạo tin mới', async () => {
  const { channelId } = await newSpace(lan, [{ user: an }]);
  const b = await openSocket(an);
  assert.deepEqual(await b.socket.emitWithAck('channel:join', { channelId }), { ok: true });

  const clientId = randomUUID();
  const started = Date.now();
  const first = await lan.call('POST', `/channels/${channelId}/messages`, { clientId, content: '  Xin chào  ' });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.content, 'Xin chào');
  assert.equal(first.json.clientId, clientId, 'người gửi thấy clientId của mình');
  assert.equal(first.json.authorRole, 'OWNER');

  assert.ok(await waitFor(() => b.events.some((e) => e.type === 'MESSAGE_CREATED')), 'B nhận MESSAGE_CREATED');
  assert.ok(Date.now() - started < 1000);
  const received = b.events.find((e) => e.type === 'MESSAGE_CREATED')!.payload.message as Record<string, unknown>;
  assert.equal(received.id, first.json.id);
  assert.equal(received.clientId, null, 'người khác không thấy clientId');

  const again = await lan.call('POST', `/channels/${channelId}/messages`, { clientId, content: 'Xin chào' });
  assert.equal(again.status, 200);
  assert.equal(again.json.id, first.json.id);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(b.events.filter((e) => e.type === 'MESSAGE_CREATED').length, 1, 'B chỉ nhận 1 sự kiện');

  // F5: lịch sử vẫn còn
  const history = await an.call('GET', `/channels/${channelId}/messages`);
  assert.equal(history.status, 200);
  assert.deepEqual(history.json.items.map((m: { id: string }) => m.id), [first.json.id]);
  assert.equal(history.json.hasMore, false);
});

test('AC-F09-05: 75 tin → tải 3 trang 30, 30, 15 không trùng, đúng thứ tự; after lấy tin mới hơn', async () => {
  const { channelId } = await newSpace(lan, [{ user: an }]);
  for (let i = 1; i <= 75; i++) {
    await prisma.message.create({ data: { channelId, authorId: lan.id, clientId: randomUUID(), content: `Tin ${i}` } });
  }
  const page1 = await an.call('GET', `/channels/${channelId}/messages`);
  assert.equal(page1.json.items.length, 30);
  assert.equal(page1.json.hasMore, true);
  assert.equal(page1.json.items[29].content, 'Tin 75', 'trang đầu sắp cũ → mới, kết thúc ở tin mới nhất');
  const page2 = await an.call('GET', `/channels/${channelId}/messages?before=${page1.json.items[0].id}`);
  assert.equal(page2.json.items.length, 30);
  assert.equal(page2.json.hasMore, true);
  const page3 = await an.call('GET', `/channels/${channelId}/messages?before=${page2.json.items[0].id}`);
  assert.equal(page3.json.items.length, 15);
  assert.equal(page3.json.hasMore, false);

  const all = [...page3.json.items, ...page2.json.items, ...page1.json.items].map((m: { content: string }) => m.content);
  assert.deepEqual(all, Array.from({ length: 75 }, (_, i) => `Tin ${i + 1}`));

  const newer = await an.call('GET', `/channels/${channelId}/messages?after=${page3.json.items[14].id}&limit=5`);
  assert.deepEqual(newer.json.items.map((m: { content: string }) => m.content), ['Tin 16', 'Tin 17', 'Tin 18', 'Tin 19', 'Tin 20']);
  assert.equal(newer.json.hasMore, true);

  const other = await newSpace(lan);
  const wrong = await lan.call('GET', `/channels/${other.channelId}/messages?before=${page1.json.items[0].id}`);
  assert.equal(wrong.status, 400, 'tin mốc phải thuộc kênh này');
});

test('AC-F09-06/07: nội dung rỗng hoặc quá dài bị chặn; chỉ có ảnh thì được; trả lời tin ở kênh khác bị chặn', async () => {
  const { channelId } = await newSpace(an);
  const other = await newSpace(an);

  const empty = await sendMsg(an, channelId, { content: '   ' });
  assert.equal(empty.status, 400);
  assert.ok(empty.json.fieldErrors.content);
  const long = await sendMsg(an, channelId, { content: 'a'.repeat(4001) });
  assert.equal(long.status, 400);

  const image = await an.upload('anh.png', 'image/png', 100);
  assert.equal(image.status, 201, image.text);
  const imageOnly = await sendMsg(an, channelId, { content: '', attachmentIds: [image.json.id] });
  assert.equal(imageOnly.status, 201, imageOnly.text);
  assert.equal(imageOnly.json.attachments[0].kind, 'IMAGE');

  const reused = await sendMsg(an, channelId, { content: 'lại ảnh cũ', attachmentIds: [image.json.id] });
  assert.equal(reused.status, 400, 'một file chỉ gắn vào một tin');

  const elsewhere = await sendMsg(an, other.channelId, { content: 'tin ở kênh khác' });
  const badReply = await sendMsg(an, channelId, { content: 'trả lời', replyToId: elsewhere.json.id });
  assert.equal(badReply.status, 400);
  assert.ok(badReply.json.fieldErrors.replyToId);
});

test('AC-F09-08/09/10: người ngoài nhận 404; xem trước community chỉ đọc; Space đã đóng chỉ đọc', async () => {
  const { spaceId, channelId } = await newSpace(lan, [{ user: an }]);
  assert.equal((await cuong.call('GET', `/channels/${channelId}/messages`)).status, 404);
  assert.equal((await sendMsg(cuong, channelId, { content: 'xin chào' })).status, 404);
  const c = await openSocket(cuong);
  const ack = await c.socket.emitWithAck('channel:join', { channelId });
  assert.equal(ack.ok, false);

  // Community PUBLIC do Lan tạo; Cường cùng trường chưa tham gia: đọc được, gửi 403
  const communityId = await newCommunity('Chat preview');
  const channel = await prisma.channel.findFirstOrThrow({ where: { communityId } });
  assert.equal((await cuong.call('GET', `/channels/${channel.id}/messages`)).status, 200);
  assert.equal((await sendMsg(cuong, channel.id, { content: 'cho mình hỏi' })).status, 403);
  assert.deepEqual(await c.socket.emitWithAck('channel:join', { channelId: channel.id }), { ok: true });

  await prisma.space.update({ where: { id: spaceId }, data: { status: 'CLOSED' } });
  assert.equal((await sendMsg(an, channelId, { content: 'còn ai không' })).status, 403);
  assert.equal((await an.call('GET', `/channels/${channelId}/messages`)).status, 200);
});

test('AC-F09-11: bị kick thì không nhận thêm sự kiện và không đọc lịch sử được nữa', async () => {
  const { spaceId, channelId } = await newSpace(lan, [{ user: an }]);
  const b = await openSocket(an);
  await b.socket.emitWithAck('channel:join', { channelId });

  assert.equal((await lan.call('DELETE', `/spaces/${spaceId}/members/${an.id}`)).status, 204);
  assert.ok(await waitFor(() => b.events.some((e) => e.type === 'CHANNEL_ACCESS_REVOKED')));
  assert.deepEqual(b.events.find((e) => e.type === 'CHANNEL_ACCESS_REVOKED')!.payload, { channelId, reason: 'KICKED' });

  assert.equal((await sendMsg(lan, channelId, { content: 'sau khi kick' })).status, 201);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(b.events.filter((e) => e.type === 'MESSAGE_CREATED').length, 0);
  assert.equal((await an.call('GET', `/channels/${channelId}/messages`)).status, 404);
});

test('AC-F09-12/13/14: sửa phát MESSAGE_UPDATED; Member không sửa / xóa tin người khác; Moderator xóa được', async () => {
  const { channelId } = await newSpace(lan, [{ user: an }, { user: binh, role: 'MODERATOR' }]);
  const b = await openSocket(an);
  await b.socket.emitWithAck('channel:join', { channelId });

  const original = await sendMsg(lan, channelId, { content: 'Họp lúc 8h' });
  const reply = await sendMsg(lan, channelId, { content: 'nhớ nhé', replyToId: original.json.id });
  assert.equal(reply.json.replyTo.excerpt, 'Họp lúc 8h');

  assert.equal((await an.call('PATCH', `/messages/${original.json.id}`, { content: 'Họp lúc 9h' })).status, 403);
  assert.equal((await an.call('DELETE', `/messages/${original.json.id}`)).status, 403);

  const edited = await lan.call('PATCH', `/messages/${original.json.id}`, { content: 'Họp lúc 9h' });
  assert.equal(edited.status, 200);
  assert.equal(edited.json.isEdited, true);
  assert.ok(await waitFor(() => b.events.some((e) => e.type === 'MESSAGE_UPDATED')));
  const updated = b.events.find((e) => e.type === 'MESSAGE_UPDATED')!.payload.message as Record<string, unknown>;
  assert.equal(updated.content, 'Họp lúc 9h');

  assert.equal((await binh.call('DELETE', `/messages/${original.json.id}`)).status, 204);
  assert.ok(await waitFor(() => b.events.some((e) => e.type === 'MESSAGE_DELETED')));
  assert.deepEqual(b.events.find((e) => e.type === 'MESSAGE_DELETED')!.payload, { channelId, messageId: original.json.id });

  const history = await an.call('GET', `/channels/${channelId}/messages`);
  const [gone, answer] = history.json.items;
  assert.equal(gone.isDeleted, true);
  assert.equal(gone.content, '');
  assert.deepEqual(answer.replyTo, { id: original.json.id, authorName: gone.author.fullName, excerpt: '', isDeleted: true });
  assert.equal((await lan.call('PATCH', `/messages/${original.json.id}`, { content: 'sửa lại' })).status, 404);
});

test('Ghim tin: Owner / Moderator, tối đa 3 mỗi kênh, phát MESSAGE_UPDATED; xóa thì bỏ ghim', async () => {
  const { channelId } = await newSpace(cuong, [{ user: an }, { user: lan, role: 'MODERATOR' }]);
  const b = await openSocket(an);
  await b.socket.emitWithAck('channel:join', { channelId });
  const m: { id: string }[] = [];
  for (let i = 0; i < 4; i++) m.push((await sendMsg(i % 2 ? an : cuong, channelId, { content: `Thông báo ${i}` })).json);

  assert.equal((await an.call('PUT', `/messages/${m[0].id}/pin`)).status, 403, 'Member không ghim được');
  for (const [user, msg] of [[cuong, m[2]], [lan, m[0]], [cuong, m[1]]] as const) {
    const res = await user.call('PUT', `/messages/${msg.id}/pin`);
    assert.equal(res.status, 200, res.text);
    assert.ok(res.json.pinnedAt);
  }
  assert.ok(await waitFor(() => b.events.filter((e) => e.type === 'MESSAGE_UPDATED').length >= 3));
  const event = b.events.find((e) => e.type === 'MESSAGE_UPDATED')!.payload.message as Record<string, unknown>;
  assert.equal(event.id, m[2].id);
  assert.ok(event.pinnedAt);

  assert.equal((await cuong.call('PUT', `/messages/${m[2].id}/pin`)).status, 200, 'ghim lại tin đã ghim: không đổi');
  const full = await cuong.call('PUT', `/messages/${m[3].id}/pin`);
  assert.equal(full.status, 409);
  assert.match(full.json.message, /tối đa 3/);

  // Mọi thành viên đọc được danh sách ghim, theo thứ tự ghim; lịch sử tin có pinnedAt
  const pins = await an.call('GET', `/channels/${channelId}/pins`);
  assert.deepEqual(pins.json.items.map((x: { id: string }) => x.id), [m[2].id, m[0].id, m[1].id]);
  const history = (await an.call('GET', `/channels/${channelId}/messages`)).json.items as { id: string; pinnedAt: string | null }[];
  assert.equal(history.find((x) => x.id === m[3].id)!.pinnedAt, null);

  // Bỏ ghim và xóa tin đang ghim đều trả chỗ
  assert.equal((await an.call('DELETE', `/messages/${m[0].id}/pin`)).status, 403);
  assert.equal((await lan.call('DELETE', `/messages/${m[0].id}/pin`)).json.pinnedAt, null);
  assert.equal((await an.call('DELETE', `/messages/${m[1].id}`)).status, 204);
  assert.equal((await cuong.call('PUT', `/messages/${m[3].id}/pin`)).status, 200);
  const after = await an.call('GET', `/channels/${channelId}/pins`);
  assert.deepEqual(after.json.items.map((x: { id: string }) => x.id), [m[2].id, m[3].id]);
});

test('Ghim tin trong kênh cộng đồng: chủ cộng đồng ghim, người chưa tham gia vẫn xem danh sách ghim của kênh công khai', async () => {
  const communityId = await newCommunity('Ghim tin');
  const room = (await lan.call('GET', `/communities/${communityId}/chat`)).json;
  const channelId = room.channelGroups[0].channels[0].id as string;
  const msg = (await sendMsg(lan, channelId, { content: 'Nội quy cộng đồng' })).json;
  assert.equal((await lan.call('PUT', `/messages/${msg.id}/pin`)).status, 200);
  const pins = await binh.call('GET', `/channels/${channelId}/pins`);
  assert.equal(pins.status, 200, pins.text);
  assert.deepEqual(pins.json.items.map((x: { id: string }) => x.id), [msg.id]);
  assert.equal((await binh.call('PUT', `/messages/${msg.id}/pin`)).status, 403);
});

test('AC-F09-16: tin thứ 11 trong 10 giây nhận 429', async () => {
  const { channelId } = await newSpace(binh);
  for (let i = 1; i <= 10; i++) {
    const res = await sendMsg(binh, channelId, { content: `nhanh ${i}` });
    assert.equal(res.status, 201, res.text);
  }
  const eleventh = await sendMsg(binh, channelId, { content: 'nhanh 11' });
  assert.equal(eleventh.status, 429);
  assert.equal(eleventh.json.code, 'RATE_LIMITED');
});

test('AC-F09-04: mất kết nối lúc người kia gửi 3 tin → kết nối lại lấy đủ bằng after, không lặp', async () => {
  const { channelId } = await newSpace(cuong, [{ user: an }]);
  const first = await sendMsg(cuong, channelId, { content: 'trước khi mất mạng' });
  const b = await openSocket(an);
  await b.socket.emitWithAck('channel:join', { channelId });
  b.socket.disconnect();

  for (const text of ['một', 'hai', 'ba']) await sendMsg(cuong, channelId, { content: text });

  const back = await openSocket(an);
  await back.socket.emitWithAck('channel:join', { channelId });
  const missed = await an.call('GET', `/channels/${channelId}/messages?after=${first.json.id}`);
  assert.deepEqual(missed.json.items.map((m: { content: string }) => m.content), ['một', 'hai', 'ba']);
  assert.equal(b.events.filter((e) => e.type === 'MESSAGE_CREATED').length, 0);
});

test('AC-F09-17: không có / sai token thì socket bị từ chối với AUTH_EXPIRED', async () => {
  await assert.rejects(openSocket(null), (error: Error & { data?: { code?: string } }) => {
    assert.equal(error.data?.code, 'AUTH_EXPIRED');
    return true;
  });
});

test('BUG-002: sự kiện socket có dữ liệu sai kiểu không làm sập server', async () => {
  const { channelId } = await newSpace(cuong);
  const { socket } = await openSocket(cuong);
  for (const type of ['channel:join', 'channel:leave']) {
    // Chỗ của hàm ack lại là số, chữ, object hoặc null
    for (const ack of [5, 'abc', {}, null]) socket.emit(type, { channelId }, ack);
    for (const payload of [null, 5, 'abc', { channelId: 5 }]) socket.emit(type, payload);
    socket.emit(type);
  }
  assert.equal((await socket.timeout(2000).emitWithAck('channel:join', null)).ok, false);
  assert.deepEqual(await socket.timeout(2000).emitWithAck('channel:join', { channelId }), { ok: true });
  assert.equal((await fetch(`${API}/health`)).status, 200);
});
