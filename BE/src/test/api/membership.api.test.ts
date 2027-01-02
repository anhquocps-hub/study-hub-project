import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../db/client.js';
import { an, binh, cuong, lan } from './helpers.js';

/** Lan đăng bài tìm teammate với `seats` chỗ, trả về postId. */
async function newTeammatePost(seats: number, name = 'Expense Tracker') {
  const res = await lan.call('POST', '/posts', {
    type: 'FIND_TEAMMATE',
    content: 'Tìm thêm bạn làm project cùng',
    project: { projectName: name, techStack: ['React'], roles: [{ role: 'Dev', count: seats }], levels: [] },
  });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

type User = typeof an;

async function requestJoin(user: User, postId: string, message = 'Mình biết React 1 năm') {
  const res = await user.call('POST', `/posts/${postId}/join-requests`, { message });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

const recruitmentOf = async (user: User, postId: string) => (await user.call('GET', `/posts/${postId}`)).json.recruitment;

test('AC-F07-01/03/04: gửi, hủy, gửi lại vẫn 1 bản ghi; không hủy được yêu cầu đã xử lý', async () => {
  const postId = await newTeammatePost(2);
  const id = await requestJoin(an, postId);
  assert.equal((await recruitmentOf(an, postId)).viewer.joinRequestStatus, 'PENDING');
  assert.equal((await recruitmentOf(lan, postId)).pendingRequestCount, 1);
  assert.equal((await recruitmentOf(an, postId)).pendingRequestCount, null);

  assert.equal((await an.call('DELETE', `/posts/${postId}/join-requests/me`)).status, 204);
  assert.equal((await recruitmentOf(an, postId)).viewer.joinRequestStatus, 'CANCELLED');
  const again = await an.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal(again.status, 201);
  assert.equal(again.json.id, id, 'gửi lại dùng lại bản ghi cũ');
  assert.equal(again.json.message, '');

  await lan.call('POST', `/join-requests/${id}/reject`);
  assert.equal((await an.call('DELETE', `/posts/${postId}/join-requests/me`)).status, 409);
});

test('AC-F07-02: các trường hợp bị chặn trả đúng mã', async () => {
  const postId = await newTeammatePost(1);
  const own = await lan.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal(own.status, 403);
  assert.equal(own.json.code, 'OWNER');

  await requestJoin(an, postId);
  const twice = await an.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal(twice.status, 409);
  assert.equal(twice.json.code, 'ALREADY_PENDING');
  assert.equal(twice.json.message, 'Bạn đã gửi yêu cầu, vui lòng chờ duyệt.');

  const rejected = await requestJoin(binh, postId);
  await lan.call('POST', `/join-requests/${rejected}/reject`);
  assert.equal((await binh.call('POST', `/posts/${postId}/join-requests`, {})).json.code, 'REJECTED_BEFORE');

  const anRequest = (await lan.call('GET', `/posts/${postId}/join-requests?status=PENDING`)).json.items[0];
  await lan.call('POST', `/join-requests/${anRequest.id}/accept`);
  assert.equal((await an.call('POST', `/posts/${postId}/join-requests`, {})).json.code, 'ALREADY_MEMBER');
  const full = await cuong.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal(full.status, 409);
  assert.equal(full.json.code, 'NOT_RECRUITING');

  const tooLong = await cuong.call('POST', `/posts/${postId}/join-requests`, { message: 'x'.repeat(501) });
  assert.equal(tooLong.status, 400);
});

test('AC-F07-05/06/07/18: lần đầu tạo Space + #general, lần sau thêm vào Space cũ, đủ người thì FULL', async () => {
  const postId = await newTeammatePost(2, 'Nhóm F07');
  const a = await requestJoin(an, postId);
  const c = await requestJoin(cuong, postId);
  const b = await requestJoin(binh, postId);

  const first = await lan.call('POST', `/join-requests/${a}/accept`);
  assert.equal(first.status, 200, first.text);
  assert.equal(first.json.spaceCreated, true);
  assert.equal(first.json.recruitment.acceptedCount, 1);
  assert.equal(first.json.joinRequest.status, 'ACCEPTED');
  const space = await prisma.space.findUniqueOrThrow({
    where: { id: first.json.spaceId },
    include: { members: true, channels: true },
  });
  assert.equal(space.name, 'Nhóm F07');
  assert.deepEqual(space.channels.map((ch) => [ch.name, ch.isDefault]), [['general', true]]);
  assert.equal(space.members.find((m) => m.userId === lan.id)?.role, 'OWNER');
  assert.equal(space.members.find((m) => m.userId === an.id)?.role, 'MEMBER');

  const second = await lan.call('POST', `/join-requests/${c}/accept`);
  assert.equal(second.json.spaceCreated, false);
  assert.equal(second.json.spaceId, first.json.spaceId);
  assert.equal(second.json.recruitment.status, 'FULL');
  assert.equal(await prisma.space.count({ where: { recruitment: { postId } } }), 1);

  const third = await lan.call('POST', `/join-requests/${b}/accept`);
  assert.equal(third.status, 409);

  // AC-F07-18: chỉ owner và thành viên thấy spaceId
  assert.equal((await recruitmentOf(an, postId)).spaceId, first.json.spaceId);
  assert.equal((await recruitmentOf(an, postId)).viewer.isMember, true);
  assert.equal((await recruitmentOf(binh, postId)).spaceId, null);
});

test('AC-F07-08: chấp nhận 2 yêu cầu song song khi chưa có Space → chỉ 1 Space', async () => {
  const postId = await newTeammatePost(3);
  const ids = [await requestJoin(an, postId), await requestJoin(cuong, postId)];
  const results = await Promise.all(ids.map((id) => lan.call('POST', `/join-requests/${id}/accept`)));
  assert.deepEqual(results.map((r) => r.status), [200, 200]);
  assert.equal(new Set(results.map((r) => r.json.spaceId)).size, 1);
  assert.equal(results.filter((r) => r.json.spaceCreated).length, 1);
  assert.equal((await recruitmentOf(lan, postId)).acceptedCount, 2);
});

test('AC-F07-09: còn 1 chỗ mà chấp nhận 2 người song song → đúng 1 lần thành công', async () => {
  const postId = await newTeammatePost(1);
  const ids = [await requestJoin(an, postId), await requestJoin(cuong, postId)];
  const results = await Promise.all(ids.map((id) => lan.call('POST', `/join-requests/${id}/accept`)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const r = await recruitmentOf(lan, postId);
  assert.equal(r.acceptedCount, 1);
  assert.equal(r.status, 'FULL');
});

test('AC-F07-10/11/12: từ chối, người ngoài không duyệt được, bài CLOSED thì chưa nhận được', async () => {
  const postId = await newTeammatePost(2);
  const id = await requestJoin(an, postId);

  assert.equal((await binh.call('GET', `/posts/${postId}/join-requests`)).status, 403);
  assert.equal((await binh.call('POST', `/join-requests/${id}/accept`)).status, 403);
  assert.equal((await an.call('POST', `/join-requests/${id}/reject`)).status, 403);

  await lan.call('POST', `/posts/${postId}/recruitment/close`);
  const closed = await lan.call('POST', `/join-requests/${id}/accept`);
  assert.equal(closed.status, 409);
  assert.equal(closed.json.code, 'NOT_RECRUITING');
  await lan.call('POST', `/posts/${postId}/recruitment/reopen`);
  assert.equal((await lan.call('POST', `/join-requests/${id}/accept`)).status, 200);

  const other = await requestJoin(cuong, postId);
  const rejected = await lan.call('POST', `/join-requests/${other}/reject`);
  assert.equal(rejected.json.status, 'REJECTED');
  assert.ok(rejected.json.decidedAt);

  const list = await lan.call('GET', `/posts/${postId}/join-requests`);
  assert.equal(list.json.items.length, 2);
  assert.ok(Array.isArray(list.json.items[0].user.skills));
  const mine = await an.call('GET', '/me/join-requests');
  assert.ok(mine.json.items.some((r: { postId: string }) => r.postId === postId));
});

test('AC-F07-13/14/16: mời, người được mời chấp nhận; từ chối / hủy rồi mời lại được', async () => {
  const postId = await newTeammatePost(2);
  const invite = await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: an.id, message: 'Vào nhóm mình nhé' });
  assert.equal(invite.status, 201, invite.text);
  assert.equal(invite.json.title, 'Expense Tracker');
  const mine = await an.call('GET', '/me/invitations?status=PENDING');
  assert.ok(mine.json.items.some((i: { id: string }) => i.id === invite.json.id));
  assert.equal((await recruitmentOf(an, postId)).viewer.invitationStatus, 'PENDING');

  // Người khác không thao tác được lời mời không phải của mình
  assert.equal((await binh.call('POST', `/invitations/${invite.json.id}/accept`)).status, 404);
  const accepted = await an.call('POST', `/invitations/${invite.json.id}/accept`);
  assert.equal(accepted.status, 200, accepted.text);
  assert.equal(accepted.json.spaceCreated, true);
  assert.equal(accepted.json.invitation.status, 'ACCEPTED');
  assert.equal(accepted.json.recruitment.acceptedCount, 1);

  const second = await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: cuong.id });
  assert.equal((await cuong.call('POST', `/invitations/${second.json.id}/decline`)).json.status, 'DECLINED');
  const again = await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: cuong.id });
  assert.equal(again.status, 201);
  assert.equal(again.json.id, second.json.id);
  assert.equal((await lan.call('DELETE', `/invitations/${again.json.id}`)).status, 204);
  assert.equal((await cuong.call('POST', `/invitations/${again.json.id}/accept`)).status, 409);
});

test('AC-F07-15/17: không mời người đang xin vào, chính mình, thành viên, hoặc mời trùng', async () => {
  const postId = await newTeammatePost(3);
  await requestJoin(an, postId);
  const pending = await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: an.id });
  assert.equal(pending.status, 409);
  assert.equal(pending.json.code, 'REQUEST_PENDING');

  assert.equal((await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: lan.id })).status, 409);
  assert.equal((await an.call('POST', `/posts/${postId}/invitations`, { inviteeId: binh.id })).status, 403);

  await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: binh.id });
  assert.equal((await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: binh.id })).json.code, 'ALREADY_INVITED');
  const accepted = await binh.call('POST', `/invitations/${(await binh.call('GET', '/me/invitations')).json.items[0].id}/accept`);
  assert.equal(accepted.status, 200);
  assert.equal((await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: binh.id })).json.code, 'ALREADY_MEMBER');
});

test('AC-F07-17a + Q-F07-03: bị ban không xin / được mời lại; rời nhóm thì bài FULL trả lại chỗ', async () => {
  const postId = await newTeammatePost(1);
  const id = await requestJoin(an, postId);
  const { json } = await lan.call('POST', `/join-requests/${id}/accept`);
  assert.equal(json.recruitment.status, 'FULL');

  assert.equal((await an.call('DELETE', `/spaces/${json.spaceId}/membership`)).status, 204);
  const reopened = await recruitmentOf(lan, postId);
  assert.equal(reopened.status, 'RECRUITING');
  assert.equal(reopened.acceptedCount, 0);

  // Rời nhóm rồi được xin lại
  const back = await requestJoin(an, postId);
  assert.equal((await lan.call('POST', `/join-requests/${back}/accept`)).status, 200);

  assert.equal((await lan.call('POST', `/spaces/${json.spaceId}/members/${an.id}/ban`)).status, 204);
  assert.equal((await recruitmentOf(lan, postId)).status, 'RECRUITING');
  const banned = await an.call('POST', `/posts/${postId}/join-requests`, {});
  assert.equal(banned.status, 409);
  assert.equal(banned.json.code, 'REJECTED_BEFORE');
  assert.equal((await lan.call('POST', `/posts/${postId}/invitations`, { inviteeId: an.id })).json.code, 'BANNED');
});

test('Bài thường / Find Project không có xin tham gia → 404', async () => {
  const post = await lan.call('POST', '/posts', { type: 'GENERAL', content: 'Bài viết thường thử F07' });
  assert.equal((await an.call('POST', `/posts/${post.json.id}/join-requests`, {})).status, 404);
  assert.equal((await an.call('POST', '/join-requests/00000000-0000-4000-8000-000000000000/accept')).status, 404);
});

test('AC-F04-09: xóa bài tuyển đã có Space → bài 404, Space vẫn mở và thành viên vẫn chat được', async () => {
  const postId = await newTeammatePost(2, 'Nhóm còn lại');
  const { json } = await lan.call('POST', `/join-requests/${await requestJoin(an, postId)}/accept`);
  const spaceId = json.spaceId as string;
  assert.ok(spaceId);

  assert.equal((await an.call('DELETE', `/posts/${postId}`)).status, 403, 'thành viên không xóa được bài của chủ nhóm');
  assert.equal((await lan.call('DELETE', `/posts/${postId}`)).status, 204);
  assert.equal((await lan.call('GET', `/posts/${postId}`)).status, 404);
  assert.equal((await binh.call('POST', `/posts/${postId}/join-requests`, {})).status, 404);

  const room = await an.call('GET', `/spaces/${spaceId}`);
  assert.equal(room.status, 200, room.text);
  assert.equal(room.json.status, 'ACTIVE');
  assert.equal(room.json.canPost, true);
  const channelId = room.json.channelGroups[0].channels[0].id as string;
  const sent = await an.call('POST', `/channels/${channelId}/messages`, { clientId: crypto.randomUUID(), content: 'Nhóm vẫn chạy nhé' });
  assert.equal(sent.status, 201, sent.text);
  assert.ok((await lan.call('GET', `/channels/${channelId}/messages`)).text.includes('Nhóm vẫn chạy nhé'));
});
