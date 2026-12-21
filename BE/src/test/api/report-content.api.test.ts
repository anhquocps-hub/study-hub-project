import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, binh, lan, newCommunity, signUp, signUpAdmin } from './helpers.js';

const admin = await signUpAdmin();

/** Người này đăng một bài, trả về id của bài. */
async function newPost(author: typeof lan, extra: object = {}) {
  const res = await author.call('POST', '/posts', { type: 'GENERAL', content: 'Nội dung bài viết thử nghiệm', ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

/** Người này bình luận vào một bài, trả về id của bình luận. */
async function newComment(author: typeof lan, postId: string) {
  const res = await author.call('POST', `/posts/${postId}/comments`, { content: 'Bình luận thử nghiệm' });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

const report = (from: typeof lan, targetType: string, targetId: string) =>
  from.call('POST', '/reports', { targetType, targetId, reason: 'SPAM' });

test('bài trong cộng đồng kín: người ngoài báo cáo → 404, không lộ là bài có tồn tại', async () => {
  const communityId = await newCommunity('Kín', { visibility: 'PRIVATE' });
  const postId = await newPost(lan, { communityId });
  const commentId = await newComment(lan, postId);
  assert.equal((await report(an, 'POST', postId)).status, 404);
  assert.equal((await report(an, 'COMMENT', commentId)).status, 404);
});

test('REMOVE_CONTENT: bài biến mất với mọi người, tài khoản tác giả vẫn hoạt động', async () => {
  const postId = await newPost(lan);
  const { id } = (await report(an, 'POST', postId)).json;
  const res = await admin.call('PATCH', `/admin/reports/${id}`, { status: 'RESOLVED', action: 'REMOVE_CONTENT' });
  assert.equal(res.status, 200, res.text);
  assert.equal((await an.call('GET', `/posts/${postId}`)).status, 404);
  assert.equal((await lan.call('GET', `/posts/${postId}`)).status, 404);
  assert.equal((await lan.call('GET', '/auth/me')).status, 200);
});

test('BAN_USER trên bình luận: khóa tác giả bình luận, không phải tác giả bài', async () => {
  const troll = await signUp('troll', 'uit');
  const postId = await newPost(lan);
  const commentId = await newComment(troll, postId);
  const { id } = (await report(binh, 'COMMENT', commentId)).json;
  const res = await admin.call('PATCH', `/admin/reports/${id}`, { status: 'RESOLVED', action: 'BAN_USER' });
  assert.equal(res.status, 200, res.text);
  assert.equal((await troll.call('GET', '/auth/me')).status, 403);
  assert.equal((await lan.call('GET', '/auth/me')).status, 200);
  assert.deepEqual((await lan.call('GET', `/posts/${postId}/comments`)).json.items, []);
});

test('tác giả là Admin: BAN_USER → 403, bài viết và báo cáo giữ nguyên', async () => {
  const postId = await newPost(admin);
  const { id } = (await report(lan, 'POST', postId)).json;
  const res = await admin.call('PATCH', `/admin/reports/${id}`, { status: 'RESOLVED', action: 'BAN_USER' });
  assert.equal(res.status, 403);
  assert.equal((await lan.call('GET', `/posts/${postId}`)).status, 200);
  assert.equal((await admin.call('GET', `/admin/reports/${id}`)).json.status, 'PENDING');
});
