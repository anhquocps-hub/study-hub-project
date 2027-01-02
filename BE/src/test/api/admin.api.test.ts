import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { prisma } from '../../db/client.js';
import { PROFILE_DIR } from '../../services/profile-media.service.js';
import { an, API, binh, cuong, lan, newCommunity, RUN, send, signUp, verifySchool } from './helpers.js';

// Tài khoản admin có sẵn sau `npm run db:seed`.
const login = await send('POST', '/auth/login', { email: 'admin@studyhub.vn', password: 'demo1234' });
assert.equal(login.status, 200, login.text);
const adminCookie = login.cookies.map((c) => c.split(';')[0]).join('; ');
const admin = {
  id: login.json.id as string,
  call: (method: string, path: string, body?: object) => send(method, path, body, adminCookie),
};

async function newPost(user = lan, extra: object = {}) {
  const res = await user.call('POST', '/posts', { type: 'GENERAL', content: `Bài thử kiểm duyệt ${RUN} ${Math.random()}`, ...extra });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

const report = (user: typeof an, targetType: string, targetId: string, extra: object = {}) =>
  user.call('POST', '/reports', { targetType, targetId, reason: 'SPAM', ...extra });

/** Báo cáo đang mở của một đối tượng, đọc qua API admin. */
async function reportsOf(targetId: string, targetType = 'POST') {
  const res = await admin.call('GET', `/admin/reports?targetType=${targetType}&limit=50`);
  assert.equal(res.status, 200, res.text);
  return (res.json.items as { id: string; targetId: string; status: string }[]).filter((r) => r.targetId === targetId);
}

test('AC-F12-01: gửi báo cáo bài, gửi trùng → 409', async () => {
  const postId = await newPost();
  const first = await report(an, 'POST', postId);
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.status, 'PENDING');
  const again = await report(an, 'POST', postId);
  assert.equal(again.status, 409);
  assert.equal(again.json.code, 'ALREADY_REPORTED');
});

test('AC-F12-02: không thấy đối tượng → 404, tự báo cáo → 400, OTHER thiếu mô tả → 400', async () => {
  const communityId = await newCommunity('Riêng tư F12', { visibility: 'PRIVATE' });
  const hidden = await newPost(lan, { communityId });
  assert.equal((await report(binh, 'POST', hidden)).status, 404);

  const mine = await newPost(an);
  assert.equal((await report(an, 'POST', mine)).status, 400);
  assert.equal((await report(an, 'USER', an.id)).status, 400);

  const other = await report(binh, 'USER', lan.id, { reason: 'OTHER', description: '  ' });
  assert.equal(other.status, 400);
  assert.ok(other.json.fieldErrors.description);

  assert.equal((await report(binh, 'USER', lan.id, { reason: 'OTHER', description: 'Mạo danh giảng viên' })).status, 201);
});

test('AC-F12-03: người thường gọi /admin → 403, chưa đăng nhập → 401', async () => {
  for (const path of ['/admin/stats', '/admin/reports', '/admin/posts', '/admin/communities', `/admin/users/${lan.id}/activity`]) {
    assert.equal((await lan.call('GET', path)).status, 403, path);
    assert.equal((await send('GET', path)).status, 401, path);
  }
  assert.equal((await lan.call('POST', `/admin/posts/${lan.id}/remove`)).status, 403);
});

test('AC-F02-12: chi tiết tài khoản GET /users/:id chỉ Admin xem được', async () => {
  const self = await lan.call('GET', `/users/${lan.id}`);
  assert.equal(self.status, 403, 'kể cả xem chính mình: hồ sơ thường đọc qua /profiles');
  const other = await lan.call('GET', `/users/${an.id}`);
  assert.equal(other.status, 403);
  assert.equal(other.json?.email, undefined);
  assert.equal((await send('GET', `/users/${an.id}`)).status, 401);
  const detail = await admin.call('GET', `/users/${an.id}`);
  assert.equal(detail.status, 200, detail.text);
  assert.equal(typeof detail.json.email, 'string');
});

test('AC-F12-04: thống kê có đủ số liệu, báo cáo mới làm tăng số đang chờ', async () => {
  const before = await admin.call('GET', '/admin/stats');
  assert.equal(before.status, 200, before.text);
  const s = before.json;
  for (const n of [s.users.total, s.users.active7d, s.users.banned, s.posts.total, s.communities.total, s.communities.pending, s.spaces.total, s.reports.pending]) {
    assert.equal(typeof n, 'number');
  }
  assert.equal(s.postsByDay.length, 7);
  assert.ok(s.users.active7d >= 1, 'admin vừa đăng nhập nên có ít nhất 1 người hoạt động');

  assert.equal((await report(cuong, 'POST', await newPost(binh))).status, 201);
  const after = await admin.call('GET', '/admin/stats');
  assert.equal(after.json.reports.pending, s.reports.pending + 1);
  assert.ok(after.json.postsByDay[6].count >= 1, 'bài vừa đăng nằm ở cột hôm nay');
});

test('AC-F12-05: xử lý REMOVE_CONTENT gỡ bài và đóng mọi báo cáo mở của bài', async () => {
  const postId = await newPost(lan);
  assert.equal((await report(an, 'POST', postId)).status, 201);
  assert.equal((await report(binh, 'POST', postId, { reason: 'SCAM' })).status, 201);
  const open = await reportsOf(postId);
  assert.equal(open.length, 2);

  const resolved = await admin.call('POST', `/admin/reports/${open[0]!.id}/resolve`, { action: 'REMOVE_CONTENT', note: 'Spam' });
  assert.equal(resolved.status, 200, resolved.text);
  assert.equal(resolved.json.status, 'RESOLVED');
  assert.equal(resolved.json.action, 'REMOVE_CONTENT');
  assert.equal(resolved.json.target.removed, true);
  assert.ok((await reportsOf(postId)).every((r) => r.status === 'RESOLVED'));
  assert.equal((await an.call('GET', `/posts/${postId}`)).status, 404);
});

test('AC-F12-06: BAN_USER khóa tác giả; hành động sai loại → 400', async () => {
  const commentPost = await newPost(lan);
  const comment = await cuong.call('POST', `/posts/${commentPost}/comments`, { content: `Bình luận spam ${RUN}` });
  assert.equal(comment.status, 201, comment.text);
  assert.equal((await report(an, 'COMMENT', comment.json.id)).status, 201);
  const [r] = await reportsOf(comment.json.id, 'COMMENT');

  const wrong = await admin.call('POST', `/admin/reports/${r!.id}/resolve`, { action: 'CLOSE_SPACE' });
  assert.equal(wrong.status, 400);

  const banned = await admin.call('POST', `/admin/reports/${r!.id}/resolve`, { action: 'BAN_USER' });
  assert.equal(banned.status, 200, banned.text);
  assert.equal((await cuong.call('GET', '/me/notifications')).status, 403);
  // Trả lại trạng thái cho các test khác dùng cuong.
  assert.equal((await admin.call('PATCH', `/users/${cuong.id}/status`, { status: 'ACTIVE' })).status, 200);
});

test('AC-F12-07: không đổi báo cáo đã xử lý; bác bỏ chỉ áp dụng một báo cáo', async () => {
  const userTarget = await newPost(binh);
  assert.equal((await report(an, 'POST', userTarget)).status, 201);
  assert.equal((await report(lan, 'POST', userTarget)).status, 201);
  const [a, b] = await reportsOf(userTarget);

  const reviewed = await admin.call('POST', `/admin/reports/${a!.id}/review`);
  assert.equal(reviewed.json.status, 'REVIEWED');
  const rejected = await admin.call('POST', `/admin/reports/${a!.id}/reject`, { note: 'Không vi phạm' });
  assert.equal(rejected.status, 200, rejected.text);
  assert.equal(rejected.json.status, 'REJECTED');
  assert.equal((await reportsOf(userTarget)).find((r) => r.id === b!.id)?.status, 'PENDING');

  assert.equal((await admin.call('POST', `/admin/reports/${a!.id}/resolve`, { action: 'NONE' })).status, 409);
  assert.equal((await admin.call('POST', `/admin/reports/${a!.id}/reject`)).status, 409);
});

test('AC-F12-08: lọc theo trạng thái và loại, kèm nội dung đối tượng', async () => {
  const postId = await newPost(lan, { title: `Tiêu đề bị báo cáo ${RUN}` });
  assert.equal((await report(an, 'POST', postId)).status, 201);
  const res = await admin.call('GET', '/admin/reports?status=OPEN&targetType=POST&limit=50');
  assert.equal(res.status, 200);
  assert.ok(res.json.items.every((r: { status: string; targetType: string }) => ['PENDING', 'REVIEWED'].includes(r.status) && r.targetType === 'POST'));
  const mine = res.json.items.find((r: { targetId: string }) => r.targetId === postId);
  assert.equal(mine.target.label, `Tiêu đề bị báo cáo ${RUN}`);
  assert.equal(mine.target.author.id, lan.id);
  assert.equal(mine.target.removed, false);
  assert.equal(mine.openReportsOnTarget, 1);
  assert.deepEqual(mine.allowedActions, ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.equal(typeof res.json.counts.PENDING, 'number');
});

test('AC-F12-09: gỡ và khôi phục bài từ trang kiểm duyệt', async () => {
  const postId = await newPost(an);
  const removed = await admin.call('POST', `/admin/posts/${postId}/remove`);
  assert.equal(removed.status, 200, removed.text);
  assert.ok(removed.json.removedAt);
  assert.equal((await lan.call('GET', `/posts/${postId}`)).status, 404);
  assert.equal((await admin.call('POST', `/admin/posts/${postId}/remove`)).status, 409);

  const list = await admin.call('GET', `/admin/posts?status=REMOVED&q=${encodeURIComponent(`kiểm duyệt ${RUN}`)}`);
  assert.ok(list.json.items.some((p: { id: string }) => p.id === postId));

  const restored = await admin.call('POST', `/admin/posts/${postId}/restore`);
  assert.equal(restored.json.removedAt, null);
  assert.equal((await lan.call('GET', `/posts/${postId}`)).status, 200);
});

test('AC-F12-10, AC-F03-07: duyệt và từ chối cộng đồng gắn trường chờ duyệt', async () => {
  // BR-F14-06: người dùng đã xác minh trường tạo cộng đồng môn học của trường → chờ admin duyệt.
  await verifySchool(an);
  const create = (name: string) => an.call('POST', '/communities', { name: `${name} ${RUN}`, type: 'SUBJECT', universityId: 'hcmute' });
  const first = await create('Trường đề xuất A');
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.status, 'PENDING_APPROVAL');
  assert.equal((await binh.call('GET', `/communities/${first.json.id}`)).status, 404);

  const pending = await admin.call('GET', '/admin/communities?status=PENDING_APPROVAL&limit=50');
  assert.ok(pending.json.items.some((c: { id: string }) => c.id === first.json.id));

  const approved = await admin.call('POST', `/admin/communities/${first.json.id}/approve`);
  assert.equal(approved.status, 200, approved.text);
  assert.equal(approved.json.status, 'ACTIVE');
  assert.equal((await binh.call('GET', `/communities/${first.json.id}`)).status, 200);
  assert.equal((await admin.call('POST', `/admin/communities/${first.json.id}/approve`)).status, 409);

  const second = await create('Trường đề xuất B');
  const rejected = await admin.call('POST', `/admin/communities/${second.json.id}/reject`);
  assert.equal(rejected.json.status, 'REJECTED');
  // Người tạo vẫn xem được để biết đề xuất bị từ chối (BR-F03-06); người khác nhận 404.
  assert.equal((await an.call('GET', `/communities/${second.json.id}`)).json.status, 'REJECTED');
  assert.equal((await binh.call('GET', `/communities/${second.json.id}`)).status, 404);
  assert.equal((await admin.call('POST', `/admin/communities/${second.json.id}/fly`)).status, 400);
});

test('AC-F12-11: lưu trữ rồi khôi phục cộng đồng, giữ thành viên', async () => {
  const id = await newCommunity('Lưu trữ F12');
  assert.equal((await an.call('POST', `/communities/${id}/join`)).status, 200);
  const archived = await admin.call('POST', `/admin/communities/${id}/archive`);
  assert.equal(archived.json.status, 'ARCHIVED');
  assert.equal((await an.call('GET', `/communities/${id}`)).status, 404);

  const restored = await admin.call('POST', `/admin/communities/${id}/restore`);
  assert.equal(restored.status, 200, restored.text);
  assert.equal(restored.json.status, 'ACTIVE');
  assert.equal(restored.json.memberCount, 2);
});

test('AC-F12-12: hoạt động của người dùng', async () => {
  const postId = await newPost(binh);
  assert.equal((await report(an, 'USER', binh.id)).status, 201);
  const res = await admin.call('GET', `/admin/users/${binh.id}/activity`);
  assert.equal(res.status, 200, res.text);
  assert.ok(res.json.stats.posts >= 1);
  assert.ok(res.json.stats.reports >= 1);
  assert.equal(res.json.recentPosts[0].id, postId);
  assert.ok(Array.isArray(res.json.spaces));
  assert.equal((await admin.call('GET', `/admin/users/00000000-0000-0000-0000-000000000000/activity`)).status, 404);
});

test('AC-F12-14: tạm khóa 7 ngày → 403 kèm bannedUntil; hết hạn thì đăng nhập lại được', async () => {
  const dan = await signUp('dan', 'uit');
  const before = Date.now();
  const banned = await admin.call('PATCH', `/users/${dan.id}/status`, { status: 'BANNED', durationDays: 7 });
  assert.equal(banned.status, 200, banned.text);
  const until = new Date(banned.json.bannedUntil).getTime();
  assert.ok(Math.abs(until - (before + 7 * 86_400_000)) < 60_000, banned.text);

  assert.equal((await dan.call('GET', '/auth/me')).status, 403);
  const live = await prisma.refreshToken.count({ where: { userId: dan.id, revokedAt: null } });
  assert.equal(live, 0, 'khóa tài khoản phải thu hồi mọi phiên đăng nhập');
  const denied = await send('POST', '/auth/login', { email: dan.email, password: 'demo1234' });
  assert.equal(denied.status, 403);
  assert.match(denied.json.message, /tạm khóa đến/);

  // Giả lập đã qua 7 ngày: dời hạn về quá khứ.
  await prisma.user.update({ where: { id: dan.id }, data: { bannedUntil: new Date(Date.now() - 1000) } });
  const back = await send('POST', '/auth/login', { email: dan.email, password: 'demo1234' });
  assert.equal(back.status, 200, back.text);
  const detail = await admin.call('GET', `/users/${dan.id}`);
  assert.equal(detail.json.status, 'ACTIVE');
  assert.equal(detail.json.bannedUntil, null);

  assert.equal((await admin.call('PATCH', `/users/${dan.id}/status`, { status: 'BANNED', durationDays: 31 })).status, 400);
  assert.equal((await admin.call('PATCH', `/users/${dan.id}/status`, { status: 'BANNED', durationDays: 0 })).status, 400);
  assert.equal((await admin.call('PATCH', `/users/${dan.id}/status`, { status: 'ACTIVE', durationDays: 7 })).status, 400);

  // Khóa vĩnh viễn thì xóa hạn.
  const forever = await admin.call('PATCH', `/users/${dan.id}/status`, { status: 'BANNED' });
  assert.equal(forever.json.bannedUntil, null);
});

test('AC-F12-15: lọc người dùng theo trường', async () => {
  const res = await admin.call('GET', '/users?universityId=uit&limit=100');
  assert.equal(res.status, 200, res.text);
  const items = res.json.items as { id: string; university: { id: string } | null }[];
  assert.ok(items.some((u) => u.id === binh.id), 'binh (UIT) phải có trong danh sách');
  assert.ok(!items.some((u) => u.id === lan.id), 'lan (HCMUTE) không được có');
  assert.ok(items.every((u) => u.university?.id === 'uit'));
});

/** Người dùng mới có cả ảnh đại diện và ảnh bìa (multipart, như FE gửi). */
async function userWithImages(name: string) {
  const user = await signUp(name, 'hcmute');
  for (const kind of ['avatar', 'cover']) {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(256)], { type: 'image/png' }), `${kind}.png`);
    const res = await fetch(`${API}/profiles/me/${kind}`, { method: 'PUT', headers: { cookie: user.cookie }, body: form });
    assert.equal(res.status, 200, await res.text());
  }
  const profile = (await user.call('GET', '/profiles/me')).json as { avatarUrl: string; coverUrl: string };
  return { user, avatarUrl: profile.avatarUrl, coverUrl: profile.coverUrl };
}

const onDisk = (url: string) => existsSync(path.join(PROFILE_DIR, path.basename(url)));

test('AC-F12-17: Admin gỡ ảnh đại diện / ảnh bìa của người dùng; người thường → 403; không có người dùng → 404', async () => {
  const { user, avatarUrl, coverUrl } = await userWithImages('anh-vi-pham');
  assert.equal((await an.call('DELETE', `/admin/users/${user.id}/avatar`)).status, 403);

  assert.equal((await admin.call('DELETE', `/admin/users/${user.id}/avatar`)).status, 204);
  let seen = (await an.call('GET', `/profiles/${user.id}`)).json;
  assert.equal(seen.avatarUrl, null);
  assert.equal(seen.coverUrl, coverUrl, 'ảnh bìa giữ nguyên');
  assert.equal(onDisk(avatarUrl), false, 'file ảnh bị xóa');

  assert.equal((await admin.call('DELETE', `/admin/users/${user.id}/cover`)).status, 204);
  seen = (await an.call('GET', `/profiles/${user.id}`)).json;
  assert.equal(seen.coverUrl, null);
  assert.equal(onDisk(coverUrl), false);
  assert.equal((await admin.call('DELETE', `/admin/users/${user.id}/cover`)).status, 204, 'không còn ảnh vẫn 204');
  assert.equal((await admin.call('DELETE', `/admin/users/${crypto.randomUUID()}/avatar`)).status, 404);
});

test('AC-F12-18: xử lý báo cáo hồ sơ bằng REMOVE_CONTENT gỡ cả hai ảnh, tài khoản vẫn hoạt động', async () => {
  const { user, avatarUrl, coverUrl } = await userWithImages('ho-so-bao-cao');
  assert.equal((await report(an, 'USER', user.id)).status, 201);
  const [r] = await reportsOf(user.id, 'USER');
  const resolved = await admin.call('POST', `/admin/reports/${r!.id}/resolve`, { action: 'REMOVE_CONTENT' });
  assert.equal(resolved.status, 200, resolved.text);
  assert.equal(resolved.json.status, 'RESOLVED');

  const seen = (await an.call('GET', `/profiles/${user.id}`)).json;
  assert.equal(seen.avatarUrl, null);
  assert.equal(seen.coverUrl, null);
  assert.equal(onDisk(avatarUrl) || onDisk(coverUrl), false);
  assert.equal((await user.call('GET', '/auth/me')).status, 200, 'không khóa tài khoản');
});

type ReportNotice = { type: string; actor: unknown; targetType: string | null; outcome: string | null; label: string | null };
/** Thông báo kết quả báo cáo (ghi chạy nền): chờ tới khi đủ `count` cái có nhãn này. */
async function resultsOf(user: typeof an, label: string, count: number) {
  const until = Date.now() + 3000;
  for (;;) {
    const res = await user.call('GET', '/me/notifications?limit=50');
    const found = (res.json.items as ReportNotice[]).filter((n) => n.type === 'REPORT_RESOLVED' && n.label === label);
    if (found.length >= count || Date.now() > until) return { found, text: res.text };
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('AC-F11b-05: xử lý báo cáo → mỗi người báo cáo nhận 1 REPORT_RESOLVED, không lộ admin và ghi chú', async () => {
  const label = `Bài bị báo cáo ${RUN}`;
  const postId = await newPost(lan, { content: label });
  assert.equal((await report(binh, 'POST', postId)).status, 201);
  assert.equal((await report(cuong, 'POST', postId)).status, 201);
  const [open] = await reportsOf(postId);
  const note = `Ghi chú nội bộ ${RUN}`;
  const done = await admin.call('POST', `/admin/reports/${open!.id}/resolve`, { action: 'REMOVE_CONTENT', note });
  assert.equal(done.status, 200, done.text);

  for (const user of [binh, cuong]) {
    const { found, text } = await resultsOf(user, label, 1);
    assert.equal(found.length, 1);
    assert.deepEqual({ ...found[0], actor: found[0]!.actor }, { ...found[0], actor: null, targetType: 'POST', outcome: 'RESOLVED' });
    assert.ok(!text.includes(note) && !text.includes(admin.id), 'không lộ ghi chú và admin');
  }
  assert.equal((await resultsOf(lan, label, 0)).found.length, 0, 'tác giả bài không được báo');
});

test('BR-F11b-05: bác bỏ báo cáo → chỉ người gửi báo cáo đó nhận outcome REJECTED', async () => {
  const label = `Bài không vi phạm ${RUN}`;
  const postId = await newPost(lan, { content: label });
  assert.equal((await report(binh, 'POST', postId)).status, 201);
  assert.equal((await report(cuong, 'POST', postId)).status, 201);
  const mine = await prisma.report.findFirstOrThrow({ where: { targetId: postId, reporterId: binh.id } });
  assert.equal((await admin.call('POST', `/admin/reports/${mine.id}/reject`, { note: 'ok' })).status, 200);
  assert.deepEqual((await resultsOf(binh, label, 1)).found.map((n) => n.outcome), ['REJECTED']);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await resultsOf(cuong, label, 0)).found.length, 0, 'báo cáo của cuong vẫn đang mở');
});

test('đổi vai trò người dùng: chỉ admin; có hiệu lực ngay, không cần đăng nhập lại', async () => {
  const target = await signUp('vaitro', 'hcmute');
  const setRole = (by: { call: typeof admin.call }, id: string, role: unknown) => by.call('PATCH', `/users/${id}/role`, { role });

  // Người thường không tự nâng quyền hay đổi quyền người khác được
  assert.equal((await setRole(target, target.id, 'ADMIN')).status, 403);
  assert.equal((await setRole(an, target.id, 'ADMIN')).status, 403);
  assert.equal((await send('PATCH', `/users/${target.id}/role`, { role: 'ADMIN' })).status, 401);
  assert.equal((await target.call('GET', '/admin/stats')).status, 403);

  const promoted = await setRole(admin, target.id, 'ADMIN');
  assert.equal(promoted.status, 200, promoted.text);
  assert.equal(promoted.json.role, 'ADMIN');
  assert.equal((await target.call('GET', '/admin/stats')).status, 200);

  // Gỡ quyền thì phiên đang mở mất quyền ngay
  assert.equal((await setRole(admin, target.id, 'USER')).json.role, 'USER');
  assert.equal((await target.call('GET', '/admin/stats')).status, 403);
  assert.equal((await setRole(target, target.id, 'ADMIN')).status, 403);
});

test('đổi vai trò người dùng: vai trò sai → 400, không tìm thấy → 404, admin không tự gỡ quyền', async () => {
  const setRole = (id: string, body: object) => admin.call('PATCH', `/users/${id}/role`, body);
  assert.equal((await setRole(an.id, { role: 'SUPERADMIN' })).status, 400);
  assert.equal((await setRole(an.id, {})).status, 400);
  assert.equal((await setRole('00000000-0000-0000-0000-000000000000', { role: 'USER' })).status, 404);
  assert.equal((await setRole(admin.id, { role: 'USER' })).status, 400);
  assert.equal((await admin.call('GET', '/admin/stats')).status, 200, 'admin vẫn còn quyền');
});
