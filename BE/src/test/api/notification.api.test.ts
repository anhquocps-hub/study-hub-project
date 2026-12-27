import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as connect, type Socket } from 'socket.io-client';
import { an, API, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

type User = typeof lan;
type Notification = {
  id: string;
  type: string;
  actor: { id: string; fullName: string } | null;
  postId: string | null;
  commentId: string | null;
  excerpt: string | null;
  count: number | null;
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

const reply = async (user: User, postId: string, content: string, parentId?: string) => {
  const res = await user.call('POST', `/posts/${postId}/comments`, { content, ...(parentId && { parentId }) });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
};
/** Các thông báo của một bài, dạng "LOẠI:commentId", sắp xếp để so sánh không phụ thuộc thứ tự ghi. */
const noticesOf = async (user: User, postId: string) =>
  (await list(user)).items.filter((n) => n.postId === postId).map((n) => `${n.type}:${n.commentId}`).sort();

test('AC-F11b-02: C trả lời bình luận của B trên bài của A → B nhận REPLY_CREATED, A nhận COMMENT_CREATED', async () => {
  const postId = await newPost(`Noti trả lời ${RUN}`);
  const live = await listen(binh);
  const byB = await reply(binh, postId, 'Mình hỏi chút');
  const byC = await reply(cuong, postId, 'Mình trả lời nhé', byB);

  const pushed = await waitFor(() => live.find((e) => e.notification.postId === postId));
  assert.equal(pushed.notification.type, 'REPLY_CREATED');
  assert.equal(pushed.notification.actor?.id, cuong.id);
  assert.equal(pushed.notification.commentId, byC);
  assert.equal(pushed.notification.excerpt, 'Mình trả lời nhé');
  await eventually(lan, (n) => n.commentId === byC);
  assert.deepEqual(await noticesOf(lan, postId), [`COMMENT_CREATED:${byB}`, `COMMENT_CREATED:${byC}`].sort());

  // Trả lời một phản hồi: báo người viết phản hồi đó, không phải người viết bình luận gốc
  const byD = await reply(an, postId, 'Mình bổ sung', byC);
  const forC = await eventually(cuong, (n) => n.commentId === byD);
  assert.deepEqual(forC.map((n) => n.type), ['REPLY_CREATED']);
  assert.deepEqual(await noticesOf(binh, postId), [`REPLY_CREATED:${byC}`]);
});

test('AC-F11b-02: trả lời bình luận của chính chủ bài → chỉ một REPLY_CREATED; tự trả lời mình thì không báo', async () => {
  const postId = await newPost(`Noti trả lời chủ bài ${RUN}`);
  const byA = await reply(lan, postId, 'Ai rảnh thì vào nhé');
  await reply(lan, postId, 'Mình tự bổ sung', byA);
  const byB = await reply(binh, postId, 'Mình vào', byA);
  await eventually(lan, (n) => n.commentId === byB);
  // Thông báo ghi chạy nền: chờ thêm để chắc không có cái thứ hai tới sau
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(await noticesOf(lan, postId), [`REPLY_CREATED:${byB}`]);
});

test('BR-F11b-02: người được trả lời đã rời cộng đồng của bài thì không nhận trích đoạn', async () => {
  const communityId = await newCommunity('Noti rời');
  for (const user of [an, binh]) assert.ok((await user.call('POST', `/communities/${communityId}/join`)).status < 300);
  const post = await lan.call('POST', '/posts', { type: 'GENERAL', content: `Bài trong cộng đồng ${RUN}`, communityId });
  assert.equal(post.status, 201, post.text);
  const byAn = await reply(an, post.json.id, 'Mình sắp rời');
  assert.equal((await an.call('DELETE', `/communities/${communityId}/membership`)).status, 200);

  const byB = await reply(binh, post.json.id, 'Nội dung chỉ thành viên xem', byAn);
  assert.equal((await eventually(lan, (n) => n.commentId === byB)).length, 1);
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(await noticesOf(an, post.json.id), []);
});

const like = async (user: User, postId: string) => {
  const res = await user.call('POST', `/posts/${postId}/like`);
  assert.equal(res.status, 200, res.text);
};
const likesOf = (n: Notification, postId: string) => n.type === 'POST_LIKED' && n.postId === postId;

test('AC-F11b-03: 3 người lần lượt thích → 1 thông báo, count = 3, tên người gần nhất; tự thích thì không báo', async () => {
  const postId = await newPost(`Noti thích ${RUN}`);
  await like(lan, postId);
  const users = [an, binh, cuong];
  for (const [i, user] of users.entries()) {
    await like(user, postId);
    const found = await eventually(lan, (n) => likesOf(n, postId) && n.count === i + 1);
    assert.deepEqual(found.map((n) => n.actor?.id), [user.id]);
  }
  assert.equal((await list(lan)).items.filter((n) => likesOf(n, postId)).length, 1);

  // Bỏ thích: thông báo vẫn còn (BR-F11b-03)
  await like(cuong, postId);
  await new Promise((r) => setTimeout(r, 300));
  const [kept] = (await list(lan)).items.filter((n) => likesOf(n, postId));
  assert.ok(kept);

  // Đã đọc rồi thì lượt thích sau tạo thông báo mới
  assert.equal((await lan.call('POST', '/me/notifications/read', { ids: [kept.id] })).status, 200);
  await like(cuong, postId);
  const fresh = await eventually(lan, (n) => likesOf(n, postId) && !n.read);
  assert.equal(fresh.length, 1);
  assert.notEqual(fresh[0]?.id, kept.id);
});

test('BR-F11b-03: 3 người thích cùng lúc vẫn chỉ có 1 thông báo với count = 3', async () => {
  const postId = await newPost(`Noti thích cùng lúc ${RUN}`);
  const before = (await list(lan)).unreadCount;
  await Promise.all([an, binh, cuong].map((user) => like(user, postId)));
  await eventually(lan, (n) => likesOf(n, postId) && n.count === 3);
  await new Promise((r) => setTimeout(r, 300));
  const page = await list(lan);
  assert.deepEqual(page.items.filter((n) => likesOf(n, postId)).map((n) => n.count), [3]);
  assert.equal(page.unreadCount, before + 1);
});

test('AC-F11b-04: nhắc tên trong bài của cộng đồng riêng tư → chỉ thành viên nhận MENTIONED; sửa bài chỉ báo người mới', async () => {
  const communityId = await newCommunity('Noti nhắc tên', { visibility: 'PRIVATE' });
  for (const user of [an, cuong]) {
    assert.ok((await user.call('POST', `/communities/${communityId}/join`)).status < 300);
    assert.equal((await lan.call('PATCH', `/communities/${communityId}/members/${user.id}`, { status: 'ACTIVE' })).status, 200);
  }
  const content = `Nhắc tên trong cộng đồng ${RUN}`;
  const post = await lan.call('POST', '/posts', { type: 'GENERAL', content, communityId, mentionIds: [an.id, binh.id, lan.id] });
  assert.equal(post.status, 201, post.text);
  const postId = post.json.id as string;

  const [forAn] = await eventually(an, (n) => n.postId === postId);
  assert.equal(forAn?.type, 'MENTIONED');
  assert.equal(forAn?.actor?.id, lan.id);
  assert.equal(forAn?.excerpt, content);
  assert.equal(forAn?.commentId, null);

  assert.equal((await lan.call('PATCH', `/posts/${postId}`, { mentionIds: [an.id, cuong.id] })).status, 200);
  assert.equal((await eventually(cuong, (n) => n.postId === postId)).length, 1);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await noticesOf(an, postId)).length, 1, 'an đã được báo lúc đăng bài');
  assert.deepEqual(await noticesOf(binh, postId), [], 'binh không phải thành viên');
  assert.deepEqual(await noticesOf(lan, postId), [], 'không tự báo cho mình');
});

test('AC-F11b-07: ?unread=true chỉ trả thông báo chưa đọc; giá trị sai → 400', async () => {
  const postId = await newPost(`Noti lọc ${RUN}`);
  const first = await reply(cuong, postId, 'Bình luận một');
  const second = await reply(cuong, postId, 'Bình luận hai');
  await eventually(lan, (n) => n.commentId === second);
  const [read] = await eventually(lan, (n) => n.commentId === first);
  assert.equal((await lan.call('POST', '/me/notifications/read', { ids: [read!.id] })).status, 200);

  const res = await lan.call('GET', '/me/notifications?unread=true&limit=50');
  assert.equal(res.status, 200, res.text);
  const items = res.json.items as Notification[];
  assert.ok(items.every((n) => !n.read));
  assert.ok(items.some((n) => n.commentId === second) && !items.some((n) => n.commentId === first));
  assert.equal((await lan.call('GET', '/me/notifications?unread=co')).status, 400);
});
