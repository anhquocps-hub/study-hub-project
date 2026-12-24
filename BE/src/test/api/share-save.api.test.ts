import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prisma } from '../../db/client.js';
import { an, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// Lưu bài (trang "Đã lưu") và chia sẻ bài vào Space / tin nhắn riêng.

type User = typeof lan;

async function newPost(user: User = lan, extra: object = {}) {
  const res = await user.call('POST', '/posts', { type: 'GENERAL', content: `Bài để lưu và chia sẻ ${RUN}`, ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json as { id: string; savedByMe: boolean };
}

async function newSpace(owner: User, members: User[] = []) {
  const space = await prisma.space.create({
    data: {
      name: `Share ${RUN}`,
      ownerId: owner.id,
      members: { create: [{ userId: owner.id, role: 'OWNER' }, ...members.map((m) => ({ userId: m.id }))] },
      channels: { create: { name: 'general', isDefault: true, createdById: owner.id } },
    },
    include: { channels: true },
  });
  return { spaceId: space.id, channelId: space.channels[0].id };
}

test('lưu / bỏ lưu bài: savedByMe đổi theo, lưu hai lần không lỗi, chỉ người lưu thấy', async () => {
  const post = await newPost(lan);
  assert.equal(post.savedByMe, false);

  const saved = await an.call('PUT', `/posts/${post.id}/save`);
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.savedByMe, true);
  assert.equal((await an.call('PUT', `/posts/${post.id}/save`)).status, 200);
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).json.savedByMe, false);

  const unsaved = await an.call('DELETE', `/posts/${post.id}/save`);
  assert.equal(unsaved.status, 200);
  assert.equal(unsaved.json.savedByMe, false);
  assert.equal((await an.call('DELETE', `/posts/${post.id}/save`)).status, 200);

  assert.equal((await an.call('PUT', '/posts/00000000-0000-4000-8000-000000000000/save')).status, 404);
});

test('trang Đã lưu: lưu gần nhất trước, phân trang, bài đã xóa không hiện', async () => {
  const first = await newPost(lan);
  const second = await newPost(lan);
  const third = await newPost(lan);
  for (const p of [first, second, third]) assert.equal((await binh.call('PUT', `/posts/${p.id}/save`)).status, 200);

  const page1 = await binh.call('GET', '/me/saved-posts?limit=2');
  assert.equal(page1.status, 200, page1.text);
  assert.deepEqual(page1.json.items.map((p: { id: string }) => p.id), [third.id, second.id]);
  assert.ok(page1.json.items.every((p: { savedByMe: boolean }) => p.savedByMe));
  assert.ok(page1.json.nextCursor);

  const page2 = await binh.call('GET', `/me/saved-posts?limit=2&cursor=${page1.json.nextCursor}`);
  assert.deepEqual(page2.json.items.map((p: { id: string }) => p.id), [first.id]);
  assert.equal(page2.json.nextCursor, null);

  assert.equal((await lan.call('DELETE', `/posts/${second.id}`)).status, 204);
  const after = await binh.call('GET', '/me/saved-posts');
  assert.deepEqual(after.json.items.map((p: { id: string }) => p.id), [third.id, first.id]);
});

test('chia sẻ vào Space: tạo tin có thẻ xem trước bài, kèm lời nhắn; người ngoài Space không gửi được', async () => {
  const post = await newPost(lan, { title: null });
  const { spaceId, channelId } = await newSpace(an, [cuong]);

  const shared = await cuong.call('POST', `/posts/${post.id}/share`, { spaceId, note: 'Xem bài này nè' });
  assert.equal(shared.status, 201, shared.text);
  assert.equal(shared.json.channelId, channelId);
  assert.equal(shared.json.content, 'Xem bài này nè');
  assert.equal(shared.json.sharedPost.id, post.id);
  assert.equal(shared.json.sharedPost.isDeleted, false);
  assert.match(shared.json.sharedPost.excerpt, /Bài để lưu và chia sẻ/);

  const list = await an.call('GET', `/channels/${channelId}/messages`);
  assert.equal(list.json.items.at(-1).sharedPost.id, post.id);

  // Binh không ở trong Space
  assert.equal((await binh.call('POST', `/posts/${post.id}/share`, { spaceId })).status, 404);
  // Phải chọn đúng một nơi nhận
  assert.equal((await cuong.call('POST', `/posts/${post.id}/share`, {})).status, 400);

  // Bài bị xóa: thẻ chỉ còn isDeleted
  assert.equal((await lan.call('DELETE', `/posts/${post.id}`)).status, 204);
  const afterDelete = await an.call('GET', `/channels/${channelId}/messages`);
  const card = afterDelete.json.items.at(-1).sharedPost;
  assert.equal(card.isDeleted, true);
  assert.equal(card.excerpt, '');
});

test('chia sẻ vào tin nhắn riêng với bạn bè; bài trong cộng đồng giới hạn chỉ chia sẻ bằng link', async () => {
  if ((await an.call('GET', `/users/${binh.id}/friendship`)).json.status !== 'FRIENDS') {
    await an.call('POST', `/users/${binh.id}/friend-request`);
    await binh.call('POST', `/users/${an.id}/friend-request`);
  }
  const opened = await an.call('POST', `/users/${binh.id}/conversation`);
  assert.equal(opened.status, 200, opened.text);

  const post = await newPost(lan);
  const shared = await an.call('POST', `/posts/${post.id}/share`, { conversationId: opened.json.id });
  assert.equal(shared.status, 201, shared.text);
  assert.equal(shared.json.channelId, opened.json.channelId);
  assert.equal(shared.json.content, '');
  assert.equal(shared.json.sharedPost.id, post.id);

  // Gửi theo userId của bạn bè: vào đúng cuộc trò chuyện đó; người chưa là bạn thì bị chặn
  const byUser = await binh.call('POST', `/posts/${post.id}/share`, { userId: an.id, note: 'Gửi lại nè' });
  assert.equal(byUser.status, 201, byUser.text);
  assert.equal(byUser.json.channelId, opened.json.channelId);
  assert.equal((await cuong.call('POST', `/posts/${post.id}/share`, { userId: binh.id })).status, 403);

  const communityId = await newCommunity('Share private', { visibility: 'PRIVATE' });
  const privatePost = await newPost(lan, { communityId });
  const own = await newSpace(lan);
  const refused = await lan.call('POST', `/posts/${privatePost.id}/share`, { spaceId: own.spaceId });
  assert.equal(refused.status, 400, refused.text);
});
