import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { an, binh, cuong, lan } from './helpers.js';

// Kết bạn + nhắn tin riêng 1-1 (chỉ giữa bạn bè).

test('kết bạn: gửi → người nhận thấy lời mời → chấp nhận → cả hai là bạn bè', async () => {
  const sent = await lan.call('POST', `/users/${an.id}/friend-request`);
  assert.equal(sent.status, 201, sent.text);
  assert.equal(sent.json.status, 'OUTGOING');
  assert.equal((await lan.call('POST', `/users/${an.id}/friend-request`)).status, 409);

  const requests = await an.call('GET', '/me/friend-requests');
  const incoming = requests.json.incoming.find((r: { user: { id: string } }) => r.user.id === lan.id);
  assert.ok(incoming, 'An phải thấy lời mời của Lan');
  assert.equal((await an.call('GET', `/users/${lan.id}/friendship`)).json.status, 'INCOMING');

  // Người gửi không tự chấp nhận được
  assert.equal((await lan.call('POST', `/friend-requests/${incoming.id}/accept`)).status, 403);
  const accepted = await an.call('POST', `/friend-requests/${incoming.id}/accept`);
  assert.equal(accepted.status, 200, accepted.text);
  assert.equal(accepted.json.status, 'FRIENDS');

  const friends = await lan.call('GET', '/me/friends');
  assert.ok(friends.json.some((f: { user: { id: string } }) => f.user.id === an.id));
  assert.equal(friends.text.includes('@example.com'), false);
});

test('hai người cùng mời nhau: lời mời thứ hai chấp nhận luôn', async () => {
  await binh.call('POST', `/users/${cuong.id}/friend-request`);
  const res = await cuong.call('POST', `/users/${binh.id}/friend-request`);
  assert.equal(res.status, 201, res.text);
  assert.equal(res.json.status, 'FRIENDS');
});

test('từ chối / hủy lời mời xóa hẳn, gửi lại được', async () => {
  const sent = await lan.call('POST', `/users/${binh.id}/friend-request`);
  assert.equal(sent.status, 201);
  const requestId = (await binh.call('GET', `/users/${lan.id}/friendship`)).json.requestId;
  assert.equal((await binh.call('DELETE', `/friend-requests/${requestId}`)).status, 204);
  assert.equal((await lan.call('GET', `/users/${binh.id}/friendship`)).json.status, 'NONE');
  assert.equal((await lan.call('POST', `/users/${binh.id}/friend-request`)).status, 201);
});

test('nhắn tin riêng: chỉ bạn bè, người ngoài không đọc được, hủy kết bạn thì chỉ còn đọc', async () => {
  // Lan và Cường chưa là bạn
  assert.equal((await lan.call('POST', `/users/${cuong.id}/conversation`)).status, 403);

  // An và Lan đã là bạn (test đầu) — chạy độc lập thì tự kết bạn
  if ((await an.call('GET', `/users/${lan.id}/friendship`)).json.status !== 'FRIENDS') {
    await an.call('POST', `/users/${lan.id}/friend-request`);
    await lan.call('POST', `/users/${an.id}/friend-request`);
  }
  const opened = await an.call('POST', `/users/${lan.id}/conversation`);
  assert.equal(opened.status, 200, opened.text);
  const { id, channelId } = opened.json;
  // Mở lần hai trả đúng cuộc trò chuyện cũ
  assert.equal((await lan.call('POST', `/users/${an.id}/conversation`)).json.id, id);

  const sent = await an.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), content: 'Chào Lan!' });
  assert.equal(sent.status, 201, sent.text);

  const lanList = await lan.call('GET', '/me/conversations');
  const item = lanList.json.find((c: { id: string }) => c.id === id);
  assert.equal(item.lastMessage.content, 'Chào Lan!');
  assert.equal(item.unread, true);
  assert.equal((await lan.call('POST', `/me/conversations/${id}/read`)).status, 204);
  assert.equal((await lan.call('GET', `/me/conversations/${id}`)).json.unread, false);

  // Người ngoài: không đọc, không gửi, không xem được cuộc trò chuyện
  assert.equal((await binh.call('GET', `/channels/${channelId}/messages`)).status, 404);
  assert.equal((await binh.call('GET', `/me/conversations/${id}`)).status, 404);

  // Hủy kết bạn: vẫn đọc lại được tin cũ nhưng không gửi được nữa
  assert.equal((await lan.call('DELETE', `/users/${an.id}/friendship`)).status, 204);
  assert.equal((await an.call('GET', `/channels/${channelId}/messages`)).status, 200);
  const blocked = await an.call('POST', `/channels/${channelId}/messages`, { clientId: randomUUID(), content: 'Còn đó không?' });
  assert.equal(blocked.status, 403);
  assert.equal((await an.call('GET', `/me/conversations/${id}`)).json.canMessage, false);
});
