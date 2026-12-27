import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { an, API, binh, lan, RUN } from './helpers.js';

type User = typeof lan;
type Notification = {
  id: string;
  type: string;
  actor: { id: string; fullName: string } | null;
  postId: string | null;
  commentId: string | null;
  excerpt: string | null;
  spaceId: string | null;
  groupName: string;
  read: boolean;
};

const sockets: Socket[] = [];
after(() => sockets.forEach((s) => s.disconnect()));

/** Mở socket của người dùng, gom sự kiện NOTIFICATION_CREATED nhận được. */
async function listen(user: User) {
  const socket = connect(API, { transports: ['websocket'], extraHeaders: { cookie: user.cookie }, reconnection: false, forceNew: true });
  sockets.push(socket);
  const received: { notification: Notification; unreadCount: number }[] = [];
  socket.on('NOTIFICATION_CREATED', (payload) => received.push(payload));
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return received;
}

async function waitFor<T>(read: () => T | undefined, ms = 3000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const value = read();
    if (value !== undefined) return value;
    if (Date.now() > until) throw new Error('Hết thời gian chờ');
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Thông báo ghi chạy nền sau khi API trả về: hỏi lại cho tới khi có. */
async function eventually(user: User, match: (n: Notification) => boolean, ms = 3000) {
  const until = Date.now() + ms;
  for (;;) {
    const found = (await list(user)).items.filter(match);
    if (found.length || Date.now() > until) return found;
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function list(user: User) {
  const res = await user.call('GET', '/me/notifications');
  assert.equal(res.status, 200, res.text);
  return res.json as { items: Notification[]; nextCursor: string | null; unreadCount: number };
}

const newPost = async (projectName: string) => {
  const res = await lan.call('POST', '/posts', {
    type: 'FIND_TEAMMATE',
    content: `Thông báo F11 ${RUN}`,
    project: { projectName, techStack: ['React'], roles: [{ role: 'Frontend', count: 2 }] },
  });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
};

test('AC-F11-01: có người xin vào → chủ bài nhận thông báo realtime và trong danh sách, chưa đọc', async () => {
  const name = `Noti ${RUN}`;
  const postId = await newPost(name);
  const before = (await list(lan)).unreadCount;
  const live = await listen(lan);

  const asked = await an.call('POST', `/posts/${postId}/join-requests`, { message: 'Cho mình vào' });
  assert.equal(asked.status, 201, asked.text);

  const pushed = await waitFor(() => live.find((e) => e.notification.postId === postId));
  assert.equal(pushed.notification.type, 'JOIN_REQUEST_CREATED');
  assert.equal(pushed.notification.actor?.id, an.id);
  assert.equal(pushed.notification.groupName, name);
  assert.equal(pushed.unreadCount, before + 1);

  const page = await list(lan);
  assert.equal(page.items[0]!.id, pushed.notification.id);
  assert.equal(page.items[0]!.read, false);
  assert.equal(page.unreadCount, before + 1);

  // AC-F11-02: chấp nhận → người xin nhận thông báo kèm spaceId
  const live2 = await listen(an);
  const accepted = await lan.call('POST', `/join-requests/${asked.json.id}/accept`);
  assert.equal(accepted.status, 200, accepted.text);
  const ok = await waitFor(() => live2.find((e) => e.notification.postId === postId));
  assert.equal(ok.notification.type, 'JOIN_REQUEST_ACCEPTED');
  assert.equal(ok.notification.spaceId, accepted.json.spaceId);
  assert.equal(ok.notification.actor?.id, lan.id);
});

test('AC-F11-03: từ chối và lời mời cũng tạo thông báo; không ai nhận thông báo của người khác', async () => {
  const postId = await newPost(`Noti2 ${RUN}`);
  const asked = await binh.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal((await lan.call('POST', `/join-requests/${asked.json.id}/reject`)).status, 200);
  const forBinh = await eventually(binh, (n) => n.postId === postId);
  assert.deepEqual(forBinh.map((n) => n.type), ['JOIN_REQUEST_REJECTED']);

  const other = await newPost(`Noti3 ${RUN}`);
  assert.equal((await lan.call('POST', `/posts/${other}/invitations`, { inviteeId: binh.id })).status, 201);
  const [invite] = await eventually(binh, (n) => n.postId === other);
  assert.equal(invite?.type, 'INVITATION_CREATED');
  assert.ok(!(await list(an)).items.some((n) => n.postId === other), 'an không thấy thông báo của binh');
});

test('AC-F11-04: đánh dấu đã đọc từng cái hoặc tất cả; id của người khác bị bỏ qua', async () => {
  const mine = await list(binh);
  assert.ok(mine.unreadCount >= 2);
  const first = mine.items[0]!;

  // an thử đánh dấu thông báo của binh: không có tác dụng
  assert.equal((await an.call('POST', '/me/notifications/read', { ids: [first.id] })).status, 200);
  assert.equal((await list(binh)).items[0]!.read, false);

  const one = await binh.call('POST', '/me/notifications/read', { ids: [first.id] });
  assert.equal(one.status, 200);
  assert.equal(one.json.unreadCount, mine.unreadCount - 1);

  const all = await binh.call('POST', '/me/notifications/read', {});
  assert.equal(all.json.unreadCount, 0);
  assert.ok((await list(binh)).items.every((n) => n.read));

  assert.equal((await binh.call('POST', '/me/notifications/read', { ids: ['khong-phai-uuid'] })).status, 400);
  const res = await fetch(`${API}/me/notifications`);
  assert.equal(res.status, 401);
});

test('AC-F11b-01: B bình luận bài của A → A nhận COMMENT_CREATED realtime; A tự bình luận thì không', async () => {
  const postId = await newPost(`Noti bình luận ${RUN}`);
  const live = await listen(lan);

  const own = await lan.call('POST', `/posts/${postId}/comments`, { content: 'Chủ bài tự bình luận' });
  assert.equal(own.status, 201, own.text);
  const content = `Mình làm được phần Frontend. ${'a'.repeat(80)}`;
  const comment = await binh.call('POST', `/posts/${postId}/comments`, { content });
  assert.equal(comment.status, 201, comment.text);

  const pushed = await waitFor(() => live.find((e) => e.notification.postId === postId));
  assert.equal(pushed.notification.type, 'COMMENT_CREATED');
  assert.equal(pushed.notification.actor?.id, binh.id);
  assert.equal(pushed.notification.commentId, comment.json.id);
  assert.equal(pushed.notification.excerpt, content.slice(0, 60));
  assert.equal(pushed.notification.read, false);

  const saved = (await list(lan)).items.filter((n) => n.postId === postId);
  assert.deepEqual(saved.map((n) => n.commentId), [comment.json.id], 'chỉ có thông báo từ bình luận của binh');
  assert.ok(!(await list(binh)).items.some((n) => n.postId === postId), 'người bình luận không nhận thông báo');
});
