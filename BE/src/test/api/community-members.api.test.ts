import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, cuong, lan, newCommunity } from './helpers.js';

type User = typeof lan;
interface Notice {
  type: string;
  communityId: string | null;
  groupName: string;
  actor: { id: string } | null;
}

/** Thông báo ghi chạy nền: chờ tối đa ms cho tới khi có thông báo khớp. */
async function waitNotice(user: User, match: (n: Notice) => boolean, ms = 3000) {
  const until = Date.now() + ms;
  for (;;) {
    const res = await user.call('GET', '/me/notifications');
    assert.equal(res.status, 200, res.text);
    const found = (res.json.items as Notice[]).find(match);
    if (found || Date.now() > until) return found;
    await new Promise((r) => setTimeout(r, 100));
  }
}

const view = async (user: User, id: string) => (await user.call('GET', `/communities/${id}`)).json;

test('AC-F03-13: cộng đồng riêng tư — xin vào thì chủ được báo, thấy số chờ; duyệt thì người xin được báo và thành thành viên', async () => {
  const id = await newCommunity('Private', { visibility: 'PRIVATE' });
  assert.equal((await view(lan, id)).myRole, 'OWNER');
  assert.equal((await view(lan, id)).pendingCount, 0);

  const joined = await an.call('POST', `/communities/${id}/join`);
  assert.equal(joined.status, 200, joined.text);
  assert.equal(joined.json.membership, 'PENDING');
  assert.equal(joined.json.myRole, null);

  const asked = await waitNotice(lan, (n) => n.type === 'COMMUNITY_JOIN_REQUESTED' && n.communityId === id);
  assert.ok(asked, 'chủ nhận thông báo có người xin vào');
  assert.equal(asked.actor?.id, an.id);
  assert.match(asked.groupName, /Private/);
  assert.equal((await view(lan, id)).pendingCount, 1);

  const pending = await lan.call('GET', `/communities/${id}/members?status=PENDING`);
  assert.deepEqual(
    pending.json.items.map((m: { id: string }) => m.id),
    [an.id],
  );

  const approved = await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { status: 'ACTIVE' });
  assert.equal(approved.status, 200, approved.text);
  const told = await waitNotice(an, (n) => n.type === 'COMMUNITY_JOIN_APPROVED' && n.communityId === id);
  assert.ok(told, 'người xin nhận thông báo được duyệt');
  const mine = await view(an, id);
  assert.equal(mine.membership, 'MEMBER');
  assert.equal(mine.myRole, 'MEMBER');
  assert.equal(mine.pendingCount, 0, 'thành viên thường không thấy số chờ');
  assert.equal((await view(lan, id)).pendingCount, 0);
});

test('AC-F03-14: từ chối yêu cầu (DELETE người đang chờ) — không báo, người đó xin lại được', async () => {
  const id = await newCommunity('Reject', { visibility: 'PRIVATE' });
  await an.call('POST', `/communities/${id}/join`);
  assert.equal((await lan.call('DELETE', `/communities/${id}/members/${an.id}`)).status, 204);
  assert.equal((await view(an, id)).membership, 'NONE');
  assert.equal((await an.call('POST', `/communities/${id}/join`)).status, 200);
});

test('AC-F03-15: quyền — thành viên thường không duyệt / không xem danh sách chờ; điều hành viên duyệt được nhưng không đổi vai trò', async () => {
  const id = await newCommunity('Roles', { visibility: 'PRIVATE' });
  await an.call('POST', `/communities/${id}/join`);
  await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { status: 'ACTIVE' });
  await cuong.call('POST', `/communities/${id}/join`);

  assert.equal((await an.call('GET', `/communities/${id}/members?status=PENDING`)).status, 403);
  assert.equal((await an.call('PATCH', `/communities/${id}/members/${cuong.id}`, { status: 'ACTIVE' })).status, 403);

  assert.equal((await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' })).status, 200);
  const modView = await view(an, id);
  assert.equal(modView.myRole, 'MODERATOR');
  assert.equal(modView.pendingCount, 1, 'điều hành viên thấy số chờ');
  assert.equal((await an.call('PATCH', `/communities/${id}/members/${cuong.id}`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await an.call('PATCH', `/communities/${id}/members/${cuong.id}`, { role: 'MODERATOR' })).status, 403);
});

test('AC-F03-16: mời ra — điều hành viên mời được thành viên thường, không mời được điều hành viên khác; chủ không tự hạ quyền', async () => {
  const id = await newCommunity('Kick2');
  for (const u of [an, cuong]) await u.call('POST', `/communities/${id}/join`);
  await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' });
  await lan.call('PATCH', `/communities/${id}/members/${cuong.id}`, { role: 'MODERATOR' });
  assert.equal((await an.call('DELETE', `/communities/${id}/members/${cuong.id}`)).status, 403, 'ngang cấp');

  await lan.call('PATCH', `/communities/${id}/members/${cuong.id}`, { role: 'MEMBER' });
  assert.equal((await an.call('DELETE', `/communities/${id}/members/${cuong.id}`)).status, 204);
  assert.equal((await view(cuong, id)).membership, 'NONE');

  assert.equal((await lan.call('PATCH', `/communities/${id}/members/${lan.id}`, { role: 'MEMBER' })).status, 403);
});

test('AC-F03-17: cài đặt — chỉ chủ sửa được; đổi sang công khai thì yêu cầu đang chờ vẫn giữ', async () => {
  const id = await newCommunity('Settings', { visibility: 'PRIVATE' });
  await an.call('POST', `/communities/${id}/join`);
  assert.equal((await an.call('PATCH', `/communities/${id}`, { description: 'x' })).status, 403);

  const saved = await lan.call('PATCH', `/communities/${id}`, { description: 'Mô tả mới', visibility: 'PUBLIC' });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.json.visibility, 'PUBLIC');
  assert.equal(saved.json.description, 'Mô tả mới');
  assert.equal(saved.json.pendingCount, 1);
});

const ids = (res: { json: { items: { id: string }[] } }) => res.json.items.map((m) => m.id);

test('AC-F03-19: chủ chặn thành viên — người đó mất quyền xem chat, không xin vào lại được, nằm trong danh sách "Đã chặn"', async () => {
  const id = await newCommunity('Ban');
  assert.equal((await an.call('POST', `/communities/${id}/join`)).status, 200);
  assert.equal((await an.call('GET', `/communities/${id}/chat`)).status, 200);

  const ban = await lan.call('POST', `/communities/${id}/members/${an.id}/ban`);
  assert.equal(ban.status, 204, ban.text);
  assert.equal((await lan.call('POST', `/communities/${id}/members/${an.id}/ban`)).status, 409, 'chặn lần hai');

  const seen = await view(an, id);
  assert.equal(seen.membership, 'NONE');
  assert.equal(seen.joinBlocker, 'BANNED');
  assert.equal(seen.memberCount, 1);
  assert.equal((await an.call('GET', `/communities/${id}/chat`)).status, 403, 'mất quyền đọc chat dù cộng đồng công khai');
  const again = await an.call('POST', `/communities/${id}/join`);
  assert.equal(again.status, 403);

  assert.deepEqual(ids(await lan.call('GET', `/communities/${id}/members`)), [lan.id]);
  const banned = await lan.call('GET', `/communities/${id}/members?status=BANNED`);
  assert.equal(banned.status, 200, banned.text);
  assert.deepEqual(ids(banned), [an.id]);
});

test('AC-F03-20: quyền chặn — chỉ chủ; điều hành viên và thành viên bị 403, chủ không tự chặn; chặn được người đang chờ', async () => {
  const id = await newCommunity('BanRule', { visibility: 'PRIVATE' });
  for (const u of [an, cuong]) {
    await u.call('POST', `/communities/${id}/join`);
    await lan.call('PATCH', `/communities/${id}/members/${u.id}`, { status: 'ACTIVE' });
  }
  await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' });

  assert.equal((await an.call('POST', `/communities/${id}/members/${cuong.id}/ban`)).status, 403, 'điều hành viên');
  assert.equal((await cuong.call('GET', `/communities/${id}/members?status=BANNED`)).status, 403);
  assert.equal((await an.call('GET', `/communities/${id}/members?status=BANNED`)).status, 403);
  assert.equal((await lan.call('POST', `/communities/${id}/members/${lan.id}/ban`)).status, 400, 'tự chặn');

  // Chặn điều hành viên: về MEMBER để bỏ chặn xong không còn quyền cũ.
  assert.equal((await lan.call('POST', `/communities/${id}/members/${an.id}/ban`)).status, 204);
  const banned = await lan.call('GET', `/communities/${id}/members?status=BANNED`);
  assert.equal(banned.json.items[0].role, 'MEMBER');

  await lan.call('DELETE', `/communities/${id}/members/${cuong.id}`);
  assert.equal((await cuong.call('POST', `/communities/${id}/join`)).json.membership, 'PENDING');
  assert.equal((await lan.call('POST', `/communities/${id}/members/${cuong.id}/ban`)).status, 204, 'chặn người đang chờ');
  assert.equal((await view(lan, id)).pendingCount, 0);
  assert.equal((await cuong.call('POST', `/communities/${id}/join`)).status, 403);
});

test('AC-F03-21: bỏ chặn — xóa khỏi danh sách chặn, người đó xin vào lại như người mới; bỏ chặn người không bị chặn → 404', async () => {
  const id = await newCommunity('Unban');
  await an.call('POST', `/communities/${id}/join`);
  await lan.call('POST', `/communities/${id}/members/${an.id}/ban`);

  assert.equal((await an.call('DELETE', `/communities/${id}/members/${an.id}/ban`)).status, 403, 'tự bỏ chặn');
  assert.equal((await lan.call('DELETE', `/communities/${id}/members/${an.id}/ban`)).status, 204);
  assert.equal((await lan.call('DELETE', `/communities/${id}/members/${an.id}/ban`)).status, 404);
  assert.deepEqual(ids(await lan.call('GET', `/communities/${id}/members?status=BANNED`)), []);
  assert.equal((await view(an, id)).joinBlocker, null);
  assert.equal((await an.call('POST', `/communities/${id}/join`)).json.membership, 'MEMBER');
  assert.equal((await lan.call('DELETE', `/communities/${id}/members/${cuong.id}/ban`)).status, 404);
});
