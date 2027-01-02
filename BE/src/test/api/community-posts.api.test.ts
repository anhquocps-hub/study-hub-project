import assert from 'node:assert/strict';
import { test } from 'node:test';
import { an, binh, cuong, lan, newCommunity, RUN } from './helpers.js';

// BR-F03-12: bài trong cộng đồng chỉ thành viên xem được, kể cả cộng đồng Public.

type User = typeof lan;

async function post(user: User, communityId: string, extra: object = {}) {
  const res = await user.call('POST', '/posts', { type: 'GENERAL', content: `Tài liệu ôn thi ${RUN}`, communityId, ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json as { id: string; mentions: { id: string }[] };
}

const has = (items: { id: string }[], id: string) => items.some((p) => p.id === id);

test('AC-F03-10: cộng đồng Public: người ngoài không xem được bài ở bất cứ đâu; tham gia rồi thì xem được', async () => {
  const communityId = await newCommunity('Bài cộng đồng');
  const created = await post(lan, communityId);

  // Người ngoài: chi tiết 403 kèm tên cộng đồng, không có trong danh sách / tìm kiếm / bình luận / like
  const locked = await an.call('GET', `/posts/${created.id}`);
  assert.equal(locked.status, 403, locked.text);
  assert.equal(locked.json.code, 'COMMUNITY_MEMBERS_ONLY');
  assert.equal(locked.json.details.community.name, `Bài cộng đồng ${RUN}`);
  assert.ok(!has((await an.call('GET', `/posts?communityId=${communityId}`)).json.items, created.id));
  assert.ok(!has((await an.call('GET', '/posts')).json.items, created.id));
  const q = `/search?${new URLSearchParams({ q: `Tài liệu ôn thi ${RUN}`, tab: 'posts' })}`;
  assert.ok(has((await lan.call('GET', q)).json.items, created.id), 'tác giả phải tìm thấy bài của mình');
  assert.ok(!has((await an.call('GET', q)).json.items, created.id));
  assert.equal((await an.call('GET', `/posts/${created.id}/comments`)).status, 403);
  assert.equal((await an.call('POST', `/posts/${created.id}/like`)).status, 403);
  assert.equal((await an.call('PUT', `/posts/${created.id}/save`)).status, 403);

  // Số bài hiện ở thông tin cộng đồng (không lộ nội dung)
  assert.equal((await an.call('GET', `/communities/${communityId}`)).json.postCount, 1);

  // Tham gia: xem được, bình luận được
  assert.equal((await an.call('POST', `/communities/${communityId}/join`)).status, 200);
  assert.equal((await an.call('GET', `/posts/${created.id}`)).status, 200);
  assert.ok(has((await an.call('GET', `/posts?communityId=${communityId}`)).json.items, created.id));
  const comment = await an.call('POST', `/posts/${created.id}/comments`, { content: 'Cảm ơn bạn!' });
  assert.equal(comment.status, 201, comment.text);
});

test('AC-F03-11: rời cộng đồng: mất quyền xem kể cả bài đã lưu; tác giả rời vẫn xem được bài của mình', async () => {
  const communityId = await newCommunity('Rời cộng đồng');
  await cuong.call('POST', `/communities/${communityId}/join`);
  const mine = await post(cuong, communityId);
  const lans = await post(lan, communityId);
  assert.equal((await cuong.call('PUT', `/posts/${lans.id}/save`)).status, 200);

  assert.equal((await cuong.call('DELETE', `/communities/${communityId}/membership`)).status, 200);
  assert.equal((await cuong.call('GET', `/posts/${lans.id}`)).status, 403);
  assert.ok(!has((await cuong.call('GET', '/me/saved-posts')).json.items, lans.id));
  assert.equal((await cuong.call('GET', `/posts/${mine.id}`)).status, 200);
});

test('AC-F03-12: bài cộng đồng không chia sẻ vào chat được; chỉ tag được thành viên', async () => {
  const communityId = await newCommunity('Chia sẻ và tag');
  await an.call('POST', `/communities/${communityId}/join`);
  const created = await post(lan, communityId, { mentionIds: [an.id, binh.id] });
  // Bình không phải thành viên: bị bỏ qua
  assert.deepEqual(created.mentions.map((m) => m.id), [an.id]);

  const shared = await lan.call('POST', `/posts/${created.id}/share`, { userId: an.id });
  assert.equal(shared.status, 400, shared.text);
  assert.equal(shared.json.code, 'COMMUNITY_POST');
});

test('bài ngoài cộng đồng vẫn ai cũng xem được', async () => {
  const res = await lan.call('POST', '/posts', { type: 'GENERAL', content: `Bài bảng tin ${RUN}` });
  assert.equal((await binh.call('GET', `/posts/${res.json.id}`)).status, 200);
});
