import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prisma } from '../../db/client.js';
import { an, binh, cuong, lan, newCommunity, RUN, send } from './helpers.js';

// F08: kênh, thông tin nhóm, vai trò và đóng nhóm. Tự tạo Space, mời bạn bè và link mời: space-invite.api.test.ts.

type Channel = { id: string; name: string; position: number; isDefault: boolean };

/** Lan là chủ, An là điều hành viên, Cường là thành viên thường; Bình là người ngoài. */
async function newSpace(name = 'Nhóm F08') {
  const created = await lan.call('POST', '/spaces', { name: `${name} ${RUN}`, description: 'Mô tả ban đầu' });
  assert.equal(created.status, 201, created.text);
  const id = created.json.id as string;
  await prisma.spaceMember.createMany({
    data: [
      { spaceId: id, userId: an.id, role: 'MODERATOR', joinedVia: 'INVITE' },
      { spaceId: id, userId: cuong.id, role: 'MEMBER', joinedVia: 'INVITE' },
    ],
  });
  return { id, general: (await channelsOf(id)).find((c) => c.isDefault)! };
}

async function channelsOf(spaceId: string) {
  const res = await lan.call('GET', `/spaces/${spaceId}/channels`);
  assert.equal(res.status, 200, res.text);
  return res.json as Channel[];
}

async function newChannel(user: typeof lan, spaceId: string, name: string) {
  const res = await user.call('POST', `/spaces/${spaceId}/channels`, { name });
  assert.equal(res.status, 201, res.text);
  return res.json as Channel;
}

test('BR-F08-01: tạo kênh — chủ và điều hành viên được; thành viên, người ngoài → 403; khách → 401', async () => {
  const { id } = await newSpace();
  const byOwner = await newChannel(lan, id, 'tai-lieu');
  assert.equal(byOwner.name, 'tai-lieu');
  assert.equal(byOwner.isDefault, false);
  await newChannel(an, id, 'hoi-dap');

  assert.equal((await cuong.call('POST', `/spaces/${id}/channels`, { name: 'an-choi' })).status, 403);
  assert.equal((await binh.call('POST', `/spaces/${id}/channels`, { name: 'an-choi' })).status, 403);
  assert.equal((await send('POST', `/spaces/${id}/channels`, { name: 'an-choi' })).status, 401);
  assert.deepEqual((await channelsOf(id)).map((c) => c.name).sort(), ['general', 'hoi-dap', 'tai-lieu']);

  // Thành viên thường đọc được danh sách kênh, người ngoài thì không
  assert.equal((await cuong.call('GET', `/spaces/${id}/channels`)).status, 200);
  assert.equal((await binh.call('GET', `/spaces/${id}/channels`)).status, 403);
});

test('AC-F08-03, BR-F08-03: tên kênh sai → 400 ở name; trùng trong nhóm → 409; nhóm khác dùng lại được', async () => {
  const { id } = await newSpace();
  for (const name of ['tài-liệu', 'a', 'co khoang trang', '--', 'x'.repeat(33)]) {
    const bad = await lan.call('POST', `/spaces/${id}/channels`, { name });
    assert.equal(bad.status, 400, name);
    assert.ok(bad.json.fieldErrors.name, name);
  }
  await newChannel(lan, id, 'tai-lieu');
  assert.equal((await lan.call('POST', `/spaces/${id}/channels`, { name: 'TAI-LIEU' })).status, 409);

  const other = await newSpace('Nhóm khác');
  await newChannel(lan, other.id, 'tai-lieu');
});

test('BR-F08-01: đổi tên, đổi vị trí kênh — chủ và điều hành viên được; thành viên, người ngoài → 403', async () => {
  const { id } = await newSpace();
  const channel = await newChannel(lan, id, 'tai-lieu');
  const url = `/channels/${channel.id}`;

  const renamed = await an.call('PATCH', url, { name: 'bai-tap' });
  assert.equal(renamed.status, 200, renamed.text);
  assert.equal(renamed.json.name, 'bai-tap');
  const moved = await lan.call('PATCH', url, { position: 7 });
  assert.equal(moved.json.position, 7);
  assert.equal(moved.json.name, 'bai-tap', 'chỉ đổi vị trí thì giữ tên');

  assert.equal((await cuong.call('PATCH', url, { name: 'pha-hoai' })).status, 403);
  assert.equal((await binh.call('PATCH', url, { name: 'pha-hoai' })).status, 403);
  assert.equal((await lan.call('PATCH', url, { name: 'Bài tập' })).status, 400);
  assert.equal((await lan.call('PATCH', url, { name: 'general' })).status, 409);
  assert.equal((await lan.call('PATCH', '/channels/00000000-0000-0000-0000-000000000000', { name: 'abc' })).status, 404);
  assert.equal((await channelsOf(id)).find((c) => c.id === channel.id)?.name, 'bai-tap');
});

test('BR-F08-01/03: xóa kênh — điều hành viên chỉ xóa kênh mình tạo, #general không ai xóa được', async () => {
  const { id, general } = await newSpace();
  const byOwner = await newChannel(lan, id, 'cua-chu');
  const byMod = await newChannel(an, id, 'cua-mod');
  const byMod2 = await newChannel(an, id, 'cua-mod-2');

  assert.equal((await an.call('DELETE', `/channels/${byOwner.id}`)).status, 403);
  assert.equal((await cuong.call('DELETE', `/channels/${byMod.id}`)).status, 403);
  assert.equal((await binh.call('DELETE', `/channels/${byMod.id}`)).status, 403);
  assert.equal((await lan.call('DELETE', `/channels/${general.id}`)).status, 403);

  assert.equal((await an.call('DELETE', `/channels/${byMod.id}`)).status, 204);
  assert.equal((await lan.call('DELETE', `/channels/${byMod2.id}`)).status, 204, 'chủ xóa được kênh của người khác');
  assert.equal((await lan.call('GET', `/channels/${byMod.id}/messages`)).status, 404);
  assert.deepEqual((await channelsOf(id)).map((c) => c.name).sort(), ['cua-chu', 'general']);
});

test('BR-F03-05: kênh cộng đồng — chủ đổi tên và xóa được, thành viên → 403', async () => {
  const communityId = await newCommunity('Kênh cộng đồng');
  await an.call('POST', `/communities/${communityId}/join`);
  const created = await lan.call('POST', `/communities/${communityId}/channels`, { name: 'tai-lieu' });
  assert.equal(created.status, 201, created.text);
  const url = `/channels/${created.json.id}`;

  assert.equal((await an.call('PATCH', url, { name: 'pha-hoai' })).status, 403);
  assert.equal((await an.call('DELETE', url)).status, 403);
  assert.equal((await lan.call('PATCH', url, { name: 'de-thi' })).json.name, 'de-thi');
  assert.equal((await lan.call('DELETE', url)).status, 204);
  assert.equal((await lan.call('DELETE', url)).status, 404);
});

test('BR-F08-01: sửa tên, mô tả nhóm — chỉ chủ; dữ liệu sai → 400', async () => {
  const { id } = await newSpace();
  const name = `Tên mới ${RUN}`;
  const renamed = await lan.call('PATCH', `/spaces/${id}`, { name });
  assert.equal(renamed.status, 200, renamed.text);
  assert.equal(renamed.json.name, name);
  assert.equal(renamed.json.description, 'Mô tả ban đầu', 'chỉ đổi tên thì giữ mô tả');

  for (const user of [an, cuong, binh]) {
    assert.equal((await user.call('PATCH', `/spaces/${id}`, { name: 'Tên khác' })).status, 403);
  }
  const short = await lan.call('PATCH', `/spaces/${id}`, { name: 'ab' });
  assert.equal(short.status, 400);
  assert.ok(short.json.fieldErrors.name);
  assert.equal((await lan.call('PATCH', `/spaces/${id}`, { description: 'x'.repeat(1001) })).status, 400);
  assert.equal((await cuong.call('GET', `/spaces/${id}`)).json.name, name);
});

test('BR-F08-04/06: đóng nhóm — chỉ chủ; đóng rồi vẫn đọc được nhưng không thay đổi được gì', async () => {
  const { id, general } = await newSpace();
  const sent = await cuong.call('POST', `/channels/${general.id}/messages`, { clientId: crypto.randomUUID(), content: 'Tin trước khi đóng' });
  assert.equal(sent.status, 201, sent.text);

  for (const user of [an, cuong, binh]) assert.equal((await user.call('POST', `/spaces/${id}/close`)).status, 403);
  assert.equal((await lan.call('DELETE', `/spaces/${id}/membership`)).status, 400, 'chủ không rời nhóm được');

  const closed = await lan.call('POST', `/spaces/${id}/close`);
  assert.equal(closed.status, 200, closed.text);
  assert.equal(closed.json.status, 'CLOSED');
  assert.equal(closed.json.canPost, false);

  const history = await cuong.call('GET', `/channels/${general.id}/messages`);
  assert.equal(history.status, 200);
  assert.ok(history.text.includes('Tin trước khi đóng'));
  const late = await cuong.call('POST', `/channels/${general.id}/messages`, { clientId: crypto.randomUUID(), content: 'Tin sau khi đóng' });
  assert.ok(late.status >= 400 && late.status < 500, late.text);
  assert.ok(!(await cuong.call('GET', `/channels/${general.id}/messages`)).text.includes('Tin sau khi đóng'));

  assert.equal((await lan.call('POST', `/spaces/${id}/channels`, { name: 'moi' })).status, 400);
  assert.equal((await lan.call('PATCH', `/channels/${general.id}`, { name: 'moi' })).status, 400);
  assert.equal((await lan.call('PATCH', `/spaces/${id}`, { name: 'Tên khác' })).status, 400);
  assert.equal((await lan.call('POST', `/spaces/${id}/close`)).status, 400, 'đóng lần hai');
});

test('BR-F08-01/02: danh sách thành viên, đổi vai trò và mời ra theo cấp', async () => {
  const { id } = await newSpace();
  const members = await cuong.call('GET', `/spaces/${id}/members`);
  assert.equal(members.status, 200, members.text);
  const roles = Object.fromEntries((members.json as { id: string; role: string }[]).map((m) => [m.id, m.role]));
  assert.deepEqual(roles, { [lan.id]: 'OWNER', [an.id]: 'MODERATOR', [cuong.id]: 'MEMBER' });
  assert.ok(!members.text.includes('@'), 'không lộ email');
  assert.equal((await binh.call('GET', `/spaces/${id}/members`)).status, 403);

  const role = (user: typeof lan, target: typeof lan, value: string) =>
    user.call('PATCH', `/spaces/${id}/members/${target.id}`, { role: value });
  assert.equal((await role(an, cuong, 'MODERATOR')).status, 403);
  assert.equal((await role(cuong, cuong, 'MODERATOR')).status, 403);
  assert.equal((await role(lan, cuong, 'OWNER')).status, 400);
  assert.equal((await role(lan, binh, 'MODERATOR')).status, 404);
  assert.equal((await role(lan, lan, 'MEMBER')).status, 403, 'chủ không tự hạ quyền');
  assert.equal((await role(lan, cuong, 'MODERATOR')).json.role, 'MODERATOR');

  // An và Cường giờ cùng cấp: không mời nhau ra được, cũng không mời chủ ra được
  assert.equal((await an.call('DELETE', `/spaces/${id}/members/${cuong.id}`)).status, 403);
  assert.equal((await an.call('DELETE', `/spaces/${id}/members/${lan.id}`)).status, 403);
  assert.equal((await role(lan, cuong, 'MEMBER')).status, 200);
  assert.equal((await an.call('DELETE', `/spaces/${id}/members/${cuong.id}`)).status, 204);
  assert.equal((await cuong.call('GET', `/spaces/${id}`)).status, 403);
});
