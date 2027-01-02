import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { an, API, binh, lan, newCommunity, RUN, signUp } from './helpers.js';

const TEXT = 'Nội dung bài viết thử nghiệm';

async function newPost(user = lan, extra: object = {}) {
  const res = await user.call('POST', '/posts', { type: 'GENERAL', content: TEXT, ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json;
}

test('AC-F04-01/03: tạo bài có tag và ảnh, tag được chuẩn hóa', async () => {
  const image = await lan.upload('so-do.png', 'image/png', 2048);
  assert.equal(image.status, 201, image.text);
  assert.equal(image.json.kind, 'IMAGE');

  const post = await newPost(lan, { tags: ['#React', 'react', 'Node.js'], attachmentIds: [image.json.id] });
  assert.deepEqual(post.tags, ['React', 'Node.js']);
  assert.equal(post.attachments.length, 1);
  assert.equal(post.attachments[0].kind, 'IMAGE');
  assert.equal(post.likeCount, 0);
  assert.equal(post.commentCount, 0);
  assert.equal(post.likedByMe, false);
  assert.equal(post.isEdited, false);
  assert.equal(post.author.id, lan.id);
});

test('AC-F04-02: dữ liệu sai → 400, fieldErrors chỉ đúng trường lỗi', async () => {
  const short = await lan.call('POST', '/posts', { type: 'GENERAL', content: '123456789' });
  assert.equal(short.status, 400);
  assert.deepEqual(Object.keys(short.json.fieldErrors), ['content']);

  const badTag = await lan.call('POST', '/posts', { type: 'GENERAL', content: TEXT, tags: ['có khoảng trắng'] });
  assert.equal(badTag.status, 400);
  assert.deepEqual(Object.keys(badTag.json.fieldErrors), ['tags']);

  const tooMany = await lan.call('POST', '/posts', { type: 'GENERAL', content: TEXT, tags: 'abcdefghi'.split('') });
  assert.equal(tooMany.status, 400);
});

test('AC-F04-04: đính kèm của người khác hoặc đã dùng → 400; upload .exe → 400', async () => {
  const mine = await lan.upload('a.png', 'image/png', 100);
  const theirs = await an.call('POST', '/posts', { type: 'GENERAL', content: TEXT, attachmentIds: [mine.json.id] });
  assert.equal(theirs.status, 400);
  assert.ok(theirs.json.fieldErrors.attachmentIds);

  await newPost(lan, { attachmentIds: [mine.json.id] });
  const reused = await lan.call('POST', '/posts', { type: 'GENERAL', content: TEXT, attachmentIds: [mine.json.id] });
  assert.equal(reused.status, 400);

  const exe = await lan.upload('virus.exe', 'application/octet-stream', 100);
  assert.equal(exe.status, 400);
  const bigImage = await lan.upload('to.png', 'image/png', 6 * 1024 * 1024);
  assert.equal(bigImage.status, 400);
});

test('BR-F04-04: trình duyệt gửi mime chung chung (octet-stream) → xét theo đuôi file, lưu mime chuẩn', async () => {
  const docx = await lan.upload('Bao cao.DOCX', 'application/octet-stream', 100);
  assert.equal(docx.status, 201);
  assert.equal(docx.json.kind, 'FILE');
  assert.equal(docx.json.mimeType, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

  const zip = await lan.upload('code.zip', 'application/octet-stream', 100);
  assert.equal(zip.json.mimeType, 'application/zip');

  // Mime cụ thể nhưng sai đuôi vẫn bị chặn
  assert.equal((await lan.upload('anh.pdf', 'image/png', 100)).status, 400);
});

test('AC-F04-05/06: community PRIVATE — người ngoài không đăng được, không thấy bài (403 COMMUNITY_MEMBERS_ONLY)', async () => {
  const id = await newCommunity('Posts private', { visibility: 'PRIVATE' });
  assert.equal((await an.call('POST', '/posts', { type: 'GENERAL', content: TEXT, communityId: id })).status, 403);

  const post = await newPost(lan, { communityId: id });
  const locked = await an.call('GET', `/posts/${post.id}`);
  assert.equal(locked.status, 403);
  assert.equal(locked.json.code, 'COMMUNITY_MEMBERS_ONLY');
  assert.equal(locked.json.details.community.id, id);
  const byAuthor = await an.call('GET', `/posts?authorId=${lan.id}`);
  assert.ok(!byAuthor.json.items.some((p: { id: string }) => p.id === post.id));
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).status, 200);
});

test('AC-F04-07/08: tác giả sửa được, loại bài giữ nguyên; người khác sửa / xóa → 403', async () => {
  const post = await newPost();
  const edited = await lan.call('PATCH', `/posts/${post.id}`, { content: 'Nội dung đã sửa lại', type: 'QUESTION' });
  assert.equal(edited.status, 200, edited.text);
  assert.equal(edited.json.content, 'Nội dung đã sửa lại');
  assert.equal(edited.json.type, 'GENERAL');
  assert.equal(edited.json.isEdited, true);

  assert.equal((await an.call('PATCH', `/posts/${post.id}`, { content: 'Không phải bài của tôi' })).status, 403);
  assert.equal((await an.call('DELETE', `/posts/${post.id}`)).status, 403);
  assert.equal((await lan.call('DELETE', `/posts/${post.id}`)).status, 204);
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).status, 404);
});

test('AC-F04-10: bảng tin có bài cùng trường và bài trùng interest, không có bài không liên quan', async () => {
  const flutter = `Flutter${RUN}`;
  const react = `React${RUN}`;
  await lan.call('PATCH', '/profiles/me', { interests: [react] });
  const sameSchool = await newPost(an);
  const byInterest = await newPost(binh, { tags: [react] });
  const unrelated = await newPost(binh, { tags: [flutter] });

  const feed = await lan.call('GET', '/posts?limit=50');
  const ids = feed.json.items.map((p: { id: string }) => p.id);
  assert.ok(ids.includes(sameSchool.id), 'bài cùng trường');
  assert.ok(ids.includes(byInterest.id), 'bài trùng interest');
  assert.ok(!ids.includes(unrelated.id), 'bài không liên quan');
});

test('AC-F04-12/13: phân trang cursor không trùng bài, kể cả khi có bài mới', async () => {
  for (let i = 0; i < 3; i++) await newPost(binh);
  const page1 = await binh.call('GET', `/posts?authorId=${binh.id}&limit=2`);
  assert.equal(page1.json.items.length, 2);
  await newPost(binh); // bài mới chen vào giữa lúc cuộn
  const page2 = await binh.call('GET', `/posts?authorId=${binh.id}&limit=2&cursor=${page1.json.nextCursor}`);
  const first = page1.json.items.map((p: { id: string }) => p.id);
  for (const p of page2.json.items) assert.ok(!first.includes(p.id));
});

test('AC-F04-15/16/17: trả lời phản hồi gắn vào gốc; xóa gốc còn phản hồi thì giữ chỗ', async () => {
  const post = await newPost();
  const root = (await an.call('POST', `/posts/${post.id}/comments`, { content: 'Bình luận gốc' })).json;
  const reply = await binh.call('POST', `/posts/${post.id}/comments`, { content: 'Phản hồi', parentId: root.id });
  assert.equal(reply.json.parentId, root.id);
  const nested = await lan.call('POST', `/posts/${post.id}/comments`, { content: 'Trả lời phản hồi', parentId: reply.json.id });
  assert.equal(nested.json.parentId, root.id);

  let roots = (await lan.call('GET', `/posts/${post.id}/comments`)).json.items;
  assert.equal(roots[0].replyCount, 2);
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).json.commentCount, 3);

  assert.equal((await lan.call('DELETE', `/comments/${root.id}`)).status, 403);
  assert.equal((await an.call('PATCH', `/comments/${reply.json.id}`, { content: 'Sửa hộ' })).status, 403);
  assert.equal((await an.call('DELETE', `/comments/${root.id}`)).status, 204);

  roots = (await lan.call('GET', `/posts/${post.id}/comments`)).json.items;
  assert.equal(roots[0].isDeleted, true);
  assert.equal(roots[0].content, '');
  assert.equal(roots[0].replyCount, 2);
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).json.commentCount, 2);
});

test('Ghim bình luận: chỉ tác giả bài, chỉ bình luận gốc, tối đa 3; ghim hiện riêng ở trang đầu', async () => {
  const post = await newPost();
  const comment = async (user: typeof an, content: string) =>
    (await user.call('POST', `/posts/${post.id}/comments`, { content })).json as { id: string };
  const c = [];
  for (let i = 0; i < 5; i++) c.push(await comment(i % 2 ? binh : an, `Bình luận ${i}`));
  const reply = (await binh.call('POST', `/posts/${post.id}/comments`, { content: 'Phản hồi', parentId: c[0].id })).json;

  // Không phải tác giả bài: 403; phản hồi: 400; chưa đăng nhập không có ở đây (authenticate)
  assert.equal((await an.call('PUT', `/comments/${c[0].id}/pin`)).status, 403);
  assert.equal((await lan.call('PUT', `/comments/${reply.id}/pin`)).status, 400);

  for (const i of [3, 0, 1]) {
    const res = await lan.call('PUT', `/comments/${c[i].id}/pin`);
    assert.equal(res.status, 200, res.text);
    assert.ok(res.json.pinnedAt);
  }
  // Ghim lại cái đã ghim: không đổi, không tính thêm
  assert.equal((await lan.call('PUT', `/comments/${c[3].id}/pin`)).status, 200);
  const full = await lan.call('PUT', `/comments/${c[4].id}/pin`);
  assert.equal(full.status, 409);
  assert.match(full.json.message, /tối đa 3/);

  // Trang đầu: pinned theo thứ tự ghim; danh sách thường không lặp lại bình luận đã ghim
  const first = (await an.call('GET', `/posts/${post.id}/comments?limit=10`)).json;
  assert.deepEqual(first.pinned.map((x: { id: string }) => x.id), [c[3].id, c[0].id, c[1].id]);
  assert.deepEqual(first.items.map((x: { id: string }) => x.id), [c[4].id, c[2].id]);
  assert.equal(first.pinned[1].replyCount, 1);
  // Trang sau và luồng phản hồi không trả pinned
  const replies = (await an.call('GET', `/posts/${post.id}/comments?parentId=${c[0].id}`)).json;
  assert.equal(replies.pinned, undefined);

  // Bỏ ghim trả chỗ; xóa bình luận đang ghim cũng trả chỗ
  assert.equal((await an.call('DELETE', `/comments/${c[0].id}/pin`)).status, 403);
  const unpinned = await lan.call('DELETE', `/comments/${c[0].id}/pin`);
  assert.equal(unpinned.json.pinnedAt, null);
  assert.equal((await lan.call('PUT', `/comments/${c[4].id}/pin`)).status, 200);
  assert.equal((await binh.call('DELETE', `/comments/${c[1].id}`)).status, 204);
  assert.equal((await lan.call('PUT', `/comments/${c[2].id}/pin`)).status, 200);

  const after = (await an.call('GET', `/posts/${post.id}/comments?limit=10`)).json;
  assert.deepEqual(after.pinned.map((x: { id: string }) => x.id), [c[3].id, c[4].id, c[2].id]);
});

test('AC-F04-18/19: like bật/tắt, hai người like cùng lúc tăng đúng 2', async () => {
  const post = await newPost();
  const liked = await an.call('POST', `/posts/${post.id}/like`);
  assert.equal(liked.json.likedByMe, true);
  assert.equal(liked.json.likeCount, 1);
  const unliked = await an.call('POST', `/posts/${post.id}/like`);
  assert.equal(unliked.json.likedByMe, false);
  assert.equal(unliked.json.likeCount, 0);

  await Promise.all([an.call('POST', `/posts/${post.id}/like`), binh.call('POST', `/posts/${post.id}/like`)]);
  assert.equal((await lan.call('GET', `/posts/${post.id}`)).json.likeCount, 2);
});

test('Gắn thẻ: tìm người không lộ email, bỏ chính mình; cùng trường xếp trước', async () => {
  const name = `${RUN}`; // tên tài khoản test có dạng "Test <tên> <RUN>"
  const res = await lan.call('GET', `/users/search?q=${name}`);
  assert.equal(res.status, 200, res.text);
  const ids = res.json.map((u: { id: string }) => u.id);
  assert.ok(ids.includes(an.id) && ids.includes(binh.id));
  assert.ok(!ids.includes(lan.id));
  assert.ok(ids.indexOf(an.id) < ids.indexOf(binh.id), 'an cùng trường HCMUTE với lan nên đứng trước binh (UIT)');
  assert.equal(res.json[0].email, undefined);

  assert.deepEqual((await lan.call('GET', '/users/search?q=')).json, []);
});

test('Gắn thẻ: lưu người được gắn theo thứ tự, sửa bài thay được danh sách; id sai → 400', async () => {
  const post = await newPost(lan, { content: `${TEXT} cùng @an và @binh`, mentionIds: [an.id, binh.id, an.id, lan.id] });
  assert.deepEqual(post.mentions.map((m: { id: string }) => m.id), [an.id, binh.id]);

  const edited = await lan.call('PATCH', `/posts/${post.id}`, { mentionIds: [binh.id] });
  assert.equal(edited.status, 200, edited.text);
  assert.deepEqual(edited.json.mentions.map((m: { id: string }) => m.id), [binh.id]);

  const bad = await lan.call('POST', '/posts', { type: 'GENERAL', content: TEXT, mentionIds: ['00000000-0000-4000-8000-000000000000'] });
  assert.equal(bad.status, 400);
  assert.ok(bad.json.fieldErrors.mentionIds);
});

test('AC-F11b-06: GET /comments/:id — xem được một bình luận; đã xóa, không tồn tại → 404; gốc còn phản hồi thì giữ chỗ', async () => {
  const post = await newPost(lan);
  const root = (await an.call('POST', `/posts/${post.id}/comments`, { content: 'Bình luận gốc' })).json;
  const child = (await binh.call('POST', `/posts/${post.id}/comments`, { content: 'Phản hồi', parentId: root.id })).json;

  const got = await lan.call('GET', `/comments/${child.id}`);
  assert.equal(got.status, 200, got.text);
  assert.equal(got.json.parentId, root.id);

  assert.equal((await an.call('DELETE', `/comments/${root.id}`)).status, 204);
  const placeholder = await lan.call('GET', `/comments/${root.id}`);
  assert.equal(placeholder.status, 200);
  assert.equal(placeholder.json.isDeleted, true);
  assert.equal(placeholder.json.content, '');

  assert.equal((await binh.call('DELETE', `/comments/${child.id}`)).status, 204);
  assert.equal((await lan.call('GET', `/comments/${child.id}`)).status, 404);
  assert.equal((await lan.call('GET', `/comments/${root.id}`)).status, 404, 'hết phản hồi thì gốc đã xóa ẩn hẳn');
  assert.equal((await fetch(`${API}/comments/${root.id}`)).status, 401);
});

test('GET /comments/:id: bình luận của bài trong cộng đồng → người ngoài nhận 403 COMMUNITY_MEMBERS_ONLY', async () => {
  const communityId = await newCommunity('Xem bình luận', { visibility: 'PRIVATE' });
  const post = await newPost(lan, { communityId });
  const comment = (await lan.call('POST', `/posts/${post.id}/comments`, { content: 'Chỉ thành viên' })).json;
  const res = await an.call('GET', `/comments/${comment.id}`);
  assert.equal(res.status, 403);
  assert.equal(res.json.code, 'COMMUNITY_MEMBERS_ONLY');
});

test('AC-F04-11: người chưa có trường, môn, sở thích, cộng đồng → bảng tin hiện mọi bài xem được, mới nhất trước', async () => {
  const fresh = await signUp('moitinh', 'hcmute');
  // Đăng ký bằng email trường thì luôn có trường; tài khoản cũ có thể chưa có.
  await prisma.user.update({ where: { id: fresh.id }, data: { universityId: null } });
  const communityId = await newCommunity('Bảng tin kín', { visibility: 'PRIVATE' });
  const older = await newPost(lan);
  const newer = await newPost(binh, { tags: [`Rust${RUN}`] });
  const hidden = await newPost(lan, { communityId });

  const feed = await fresh.call('GET', '/posts?limit=50');
  assert.equal(feed.status, 200, feed.text);
  const items = feed.json.items as { id: string; createdAt: string }[];
  const at = (id: string) => items.findIndex((p) => p.id === id);
  assert.ok(at(older.id) >= 0 && at(newer.id) >= 0, 'thấy bài của cả hai trường');
  assert.ok(at(newer.id) < at(older.id), 'bài mới đứng trước');
  assert.equal(at(hidden.id), -1, 'không thấy bài cộng đồng chưa tham gia');
  const times = items.map((p) => Date.parse(p.createdAt));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
});
