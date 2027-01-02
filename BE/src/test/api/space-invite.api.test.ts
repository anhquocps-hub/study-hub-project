import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prisma } from '../../db/client.js';
import { an, binh, cuong, lan, RUN, signUp } from './helpers.js';

// Tự tạo Space, mời bạn bè, link mời và trang /spaces (mở rộng F08).

type User = typeof lan;

async function befriend(a: User, b: User) {
  if ((await a.call('GET', `/users/${b.id}/friendship`)).json.status === 'FRIENDS') return;
  await a.call('POST', `/users/${b.id}/friend-request`);
  await b.call('POST', `/users/${a.id}/friend-request`);
}

async function createSpace(owner: User, name = `Nhóm tự tạo ${RUN}`) {
  const res = await owner.call('POST', '/spaces', { name, description: 'Ôn thi cuối kỳ' });
  assert.equal(res.status, 201, res.text);
  const room = res.json as { id: string; viewerRole: string; channelGroups: { channels: { id: string; name: string }[] }[] };
  return { ...room, channels: room.channelGroups[0].channels };
}

test('AC-F08-05: tự tạo Space: người tạo là Owner, có #general, hiện ở thanh bên và trang /spaces', async () => {
  const room = await createSpace(lan);
  assert.equal(room.viewerRole, 'OWNER');
  assert.deepEqual(room.channels.map((c) => c.name), ['general']);

  const mine = await lan.call('GET', '/me/spaces');
  assert.ok(mine.json.some((s: { id: string }) => s.id === room.id));

  const overview = await lan.call('GET', '/me/spaces/overview');
  assert.equal(overview.status, 200, overview.text);
  const card = overview.json.items.find((s: { id: string }) => s.id === room.id);
  assert.equal(card.origin, 'STANDALONE');
  assert.equal(card.memberCount, 1);
  assert.equal(card.lastMessage, null);

  const bad = await lan.call('POST', '/spaces', { name: '  ' });
  assert.equal(bad.status, 400);
});

test('giới hạn 10 nhóm tự tạo đang mở', async () => {
  const owner = await signUp('gioihan', 'hcmute');
  for (let i = 0; i < 10; i += 1) await createSpace(owner, `Nhóm ${i} ${RUN}`);
  const over = await owner.call('POST', '/spaces', { name: `Nhóm 11 ${RUN}` });
  assert.equal(over.status, 409, over.text);
});

test('AC-F08-06: mời bạn bè: chỉ Owner / Moderator, chỉ bạn bè; nhận lời mời thì vào nhóm và không tính chỗ bài tuyển', async () => {
  await befriend(an, binh);
  const room = await createSpace(an);

  // Người không phải bạn bè bị bỏ qua, không làm hỏng cả lô
  const res = await an.call('POST', `/spaces/${room.id}/invites`, { userIds: [binh.id, cuong.id] });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json.invited, [binh.id]);
  assert.deepEqual(res.json.skipped, [{ userId: cuong.id, reason: 'NOT_FRIEND' }]);

  const again = await an.call('POST', `/spaces/${room.id}/invites`, { userIds: [binh.id] });
  assert.deepEqual(again.json.skipped, [{ userId: binh.id, reason: 'ALREADY_INVITED' }]);

  const candidates = await an.call('GET', `/spaces/${room.id}/invite-candidates`);
  assert.equal(candidates.json.items.find((c: { user: { id: string } }) => c.user.id === binh.id).state, 'INVITED');

  const invites = await binh.call('GET', '/me/space-invites');
  const invite = invites.json.items.find((i: { space: { id: string } }) => i.space.id === room.id);
  assert.ok(invite, invites.text);
  assert.equal(invite.inviter.id, an.id);

  // Thông báo cho người được mời
  const notes = await binh.call('GET', '/me/notifications');
  assert.ok(notes.json.items.some((n: { type: string; spaceId: string }) => n.type === 'SPACE_INVITE_CREATED' && n.spaceId === room.id));

  // Người khác không nhận thay được
  assert.equal((await cuong.call('POST', `/space-invites/${invite.id}/accept`)).status, 404);

  const accepted = await binh.call('POST', `/space-invites/${invite.id}/accept`);
  assert.equal(accepted.status, 200, accepted.text);
  assert.equal(accepted.json.spaceId, room.id);
  assert.equal((await binh.call('GET', `/spaces/${room.id}`)).status, 200);
  assert.equal((await binh.call('POST', `/space-invites/${invite.id}/accept`)).status, 409);

  const member = await prisma.spaceMember.findUniqueOrThrow({ where: { spaceId_userId: { spaceId: room.id, userId: binh.id } } });
  assert.equal(member.joinedVia, 'INVITE');

  // Member thường không mời được
  assert.equal((await binh.call('POST', `/spaces/${room.id}/invites`, { userIds: [an.id] })).status, 403);
});

test('từ chối lời mời; người bị chặn không mời lại được', async () => {
  await befriend(an, binh);
  const room = await createSpace(an);
  await an.call('POST', `/spaces/${room.id}/invites`, { userIds: [binh.id] });
  const invite = (await binh.call('GET', '/me/space-invites')).json.items.find((i: { space: { id: string } }) => i.space.id === room.id);
  assert.equal((await binh.call('POST', `/space-invites/${invite.id}/decline`)).status, 204);
  assert.ok(!(await binh.call('GET', '/me/space-invites')).json.items.some((i: { id: string }) => i.id === invite.id));

  // Mời lại sau khi từ chối được; vào rồi bị chặn thì không mời lại được
  await an.call('POST', `/spaces/${room.id}/invites`, { userIds: [binh.id] });
  const again = (await binh.call('GET', '/me/space-invites')).json.items.find((i: { space: { id: string } }) => i.space.id === room.id);
  await binh.call('POST', `/space-invites/${again.id}/accept`);
  assert.equal((await an.call('POST', `/spaces/${room.id}/members/${binh.id}/ban`)).status, 204);
  const banned = await an.call('POST', `/spaces/${room.id}/invites`, { userIds: [binh.id] });
  assert.deepEqual(banned.json.skipped, [{ userId: binh.id, reason: 'BANNED' }]);
});

test('AC-F08-07: link mời: xem trước, vào nhóm, hết lượt, thu hồi, người bị chặn không vào được', async () => {
  const room = await createSpace(lan);
  const created = await lan.call('POST', `/spaces/${room.id}/invite-links`, { expiresIn: '1d', maxUses: 1 });
  assert.equal(created.status, 201, created.text);
  const { code, id: linkId } = created.json;
  assert.ok(created.json.expiresAt);

  const preview = await cuong.call('GET', `/invites/${code}`);
  assert.equal(preview.status, 200, preview.text);
  assert.equal(preview.json.status, 'VALID');
  assert.equal(preview.json.membership, 'NONE');
  assert.equal(preview.json.space.name, `Nhóm tự tạo ${RUN}`);

  const joined = await cuong.call('POST', `/invites/${code}/join`);
  assert.equal(joined.status, 200, joined.text);
  assert.equal(joined.json.spaceId, room.id);
  // Vào lại khi đã là thành viên: không tốn lượt
  assert.equal((await cuong.call('POST', `/invites/${code}/join`)).status, 200);
  assert.equal((await cuong.call('GET', `/invites/${code}`)).json.membership, 'MEMBER');

  // Hết lượt
  assert.equal((await an.call('GET', `/invites/${code}`)).json.status, 'USED_UP');
  assert.equal((await an.call('POST', `/invites/${code}/join`)).status, 409);
  assert.ok(!(await lan.call('GET', `/spaces/${room.id}/invite-links`)).json.items.some((l: { id: string }) => l.id === linkId));

  // Thu hồi
  const open = (await lan.call('POST', `/spaces/${room.id}/invite-links`, { expiresIn: 'never' })).json;
  assert.equal(open.expiresAt, null);
  assert.equal(open.maxUses, null);
  assert.equal((await cuong.call('DELETE', `/invite-links/${open.id}`)).status, 403);
  assert.equal((await lan.call('DELETE', `/invite-links/${open.id}`)).status, 204);
  assert.equal((await an.call('GET', `/invites/${open.code}`)).json.status, 'REVOKED');

  // Bị chặn
  const third = (await lan.call('POST', `/spaces/${room.id}/invite-links`, {})).json;
  await lan.call('POST', `/spaces/${room.id}/members/${cuong.id}/ban`);
  assert.equal((await cuong.call('GET', `/invites/${third.code}`)).json.membership, 'BANNED');
  assert.equal((await cuong.call('POST', `/invites/${third.code}/join`)).status, 403);

  assert.equal((await an.call('GET', '/invites/khong-co-ma')).status, 404);
});

test('trang /spaces: tin gần nhất, nhóm đã đóng nằm ở tab riêng', async () => {
  const room = await createSpace(binh);
  const general = room.channels[0].id;
  const sent = await binh.call('POST', `/channels/${general}/messages`, { clientId: crypto.randomUUID(), content: 'Chốt lịch họp tối nay' });
  assert.equal(sent.status, 201, sent.text);

  const active = await binh.call('GET', '/me/spaces/overview?status=active');
  const card = active.json.items.find((s: { id: string }) => s.id === room.id);
  assert.equal(card.lastMessage.excerpt, 'Chốt lịch họp tối nay');
  assert.equal(card.viewerRole, 'OWNER');
  // Nhóm vừa có tin đứng đầu
  assert.equal(active.json.items[0].id, room.id);

  await binh.call('POST', `/spaces/${room.id}/close`);
  const closed = await binh.call('GET', '/me/spaces/overview?status=closed');
  assert.ok(closed.json.items.some((s: { id: string }) => s.id === room.id));
  assert.ok(!(await binh.call('GET', '/me/spaces/overview')).json.items.some((s: { id: string }) => s.id === room.id));
});
