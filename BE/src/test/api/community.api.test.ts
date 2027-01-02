import {test} from 'node:test';
import assert from 'node:assert/strict';
import {an,binh,lan,newCommunity,newSchoolCommunity,RUN,unverifySchool,verifySchool} from './helpers.js';

test('AC-F03-01: tham gia ->200, tham gia lần 2 -> 409 và số thành viên giữ nguyên',async ()=>
{
    const id = await newCommunity('Join');
    const first = await an.call('POST',`/communities/${id}/join`);
    assert.equal(first.status,200);
    assert.equal(first.json.membership,'MEMBER');
    assert.equal(first.json.memberCount,2);

    const second = await an.call('POST',`/communities/${id}/join`);
    assert.equal(second.status,409);
    const view = await an.call('GET',`/communities/${id}`);
    assert.equal(view.json.memberCount,2);
});

test('AC-F03-02: SCHOOL_ONLY: trường khác -> 403, cùng trường chưa xác minh -> 403 SCHOOL_NOT_VERIFIED, xác minh xong -> 200 (BR-F14-05)',async ()=>{
    const id = await newSchoolCommunity('School',{visibility:'SCHOOL_ONLY'});
    assert.equal((await binh.call('POST',`/communities/${id}/join`)).status,403);
    assert.equal((await binh.call('GET',`/communities/${id}`)).json.joinBlocker,'OTHER_SCHOOL');

    await unverifySchool(an);
    const notYet = await an.call('POST',`/communities/${id}/join`);
    assert.equal(notYet.status,403);
    assert.equal(notYet.json.code,'SCHOOL_NOT_VERIFIED');
    assert.equal((await an.call('GET',`/communities/${id}`)).json.joinBlocker,'NOT_VERIFIED');

    await verifySchool(an);
    const joined = await an.call('POST',`/communities/${id}/join`);
    assert.equal(joined.status,200,joined.text);
    assert.equal(joined.json.joinBlocker,null);
});

test('AC-F03-04: moderator không kick được owner → 403', async () => {
  const id = await newCommunity('Kick');
  await an.call('POST', `/communities/${id}/join`);
  const promoted = await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' });
  assert.equal(promoted.status, 200);
  assert.equal((await an.call('DELETE', `/communities/${id}/members/${lan.id}`)).status, 403);
});

test('AC-F03-05: danh sách thành viên không lộ email và mật khẩu', async () => {
  const id = await newCommunity('Privacy');
  const res = await lan.call('GET', `/communities/${id}/members`);
  assert.equal(res.status, 200);
  assert.equal(res.text.includes('.edu.vn'), false);
  assert.equal(res.text.toLowerCase().includes('password'), false);
});
test('tạo kênh cộng đồng: chủ → 201, thành viên thường → 403, tên trùng → 409', async () => {
  const id = await newCommunity('Channel');
  await an.call('POST', `/communities/${id}/join`);
  const created = await lan.call('POST', `/communities/${id}/channels`, { name: 'tai-lieu' });
  assert.equal(created.status, 201, created.text);
  assert.equal(created.json.name, 'tai-lieu');
  assert.equal((await an.call('POST', `/communities/${id}/channels`, { name: 'hoi-dap' })).status, 403);
  assert.equal((await lan.call('POST', `/communities/${id}/channels`, { name: 'tai-lieu' })).status, 409);
  const room = await an.call('GET', `/communities/${id}/chat`);
  assert.ok(room.json.channelGroups[0].channels.some((c: { name: string }) => c.name === 'tai-lieu'));
});

test('BR-F03-04: tự hủy yêu cầu tham gia đang chờ, gửi lại được; không có yêu cầu nào → 400', async () => {
  const id = await newCommunity('Hủy yêu cầu', { visibility: 'PRIVATE' });
  const cancel = () => an.call('DELETE', `/communities/${id}/join-request`);
  assert.equal((await cancel()).status, 400);

  assert.equal((await an.call('POST', `/communities/${id}/join`)).json.membership, 'PENDING');
  assert.equal((await lan.call('GET', `/communities/${id}`)).json.pendingCount, 1);
  const cancelled = await cancel();
  assert.equal(cancelled.status, 200, cancelled.text);
  assert.equal(cancelled.json.membership, 'NONE');
  assert.equal((await lan.call('GET', `/communities/${id}`)).json.pendingCount, 0);
  assert.equal((await cancel()).status, 400);

  assert.equal((await an.call('POST', `/communities/${id}/join`)).json.membership, 'PENDING');
  assert.equal((await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await cancel()).status, 400, 'đã là thành viên thì không còn yêu cầu để hủy');
  assert.equal((await an.call('GET', `/communities/${id}`)).json.membership, 'MEMBER');
});

test('AC-F03-06: chủ rời cộng đồng của mình → 400, vẫn là chủ', async () => {
  const id = await newCommunity('Chủ rời');
  assert.equal((await lan.call('DELETE', `/communities/${id}/membership`)).status, 400);
  assert.equal((await lan.call('GET', `/communities/${id}`)).json.myRole, 'OWNER');
  assert.equal((await an.call('DELETE', `/communities/${id}/membership`)).status, 400, 'người ngoài không có gì để rời');
});

test('AC-F03-08: trùng tên (khác hoa thường, dấu, gạch nối) → 409; khác loại thì tạo được', async () => {
  await newCommunity('Lập trình Web');
  const create = (name: string, extra: object = {}) => an.call('POST', '/communities', { name: `${name} ${RUN}`, type: 'INTEREST', ...extra });
  for (const name of ['LẬP TRÌNH WEB', 'lap trinh web', 'Lap-Trinh  Web']) assert.equal((await create(name)).status, 409, name);

  await verifySchool(an);
  const otherType = await create('Lập trình Web', { type: 'SUBJECT', universityId: 'hcmute' });
  assert.equal(otherType.status, 201, otherType.text);
});

test('AC-F03-08: đổi tên trùng cộng đồng khác → 409, giữ tên cũ', async () => {
  await newCommunity('Tên đã có');
  const id = await newCommunity('Tên khác');
  assert.equal((await lan.call('PATCH', `/communities/${id}`, { name: `ten da co ${RUN}` })).status, 409);
  assert.equal((await lan.call('GET', `/communities/${id}`)).json.name, `Tên khác ${RUN}`);
});

test('AC-F03-09: chỉ chủ lưu trữ được; lưu trữ xong ai mở cũng 404 và tên dùng lại được', async () => {
  const id = await newCommunity('Lưu trữ');
  await an.call('POST', `/communities/${id}/join`);
  assert.equal((await an.call('DELETE', `/communities/${id}`)).status, 403);
  assert.equal((await lan.call('DELETE', `/communities/${id}`)).status, 204);
  assert.equal((await lan.call('GET', `/communities/${id}`)).status, 404);
  assert.equal((await an.call('GET', `/communities/${id}`)).status, 404);
  assert.notEqual(await newCommunity('Lưu trữ'), id);
});

test('AC-F03-03: cộng đồng riêng tư — chờ duyệt thì không đọc được chat; được duyệt thì đọc và gửi được', async () => {
  const id = await newCommunity('Chat kín', { visibility: 'PRIVATE' });
  const channelId = (await lan.call('GET', `/communities/${id}/chat`)).json.channelGroups[0].channels[0].id as string;
  const send = () => an.call('POST', `/channels/${channelId}/messages`, { clientId: crypto.randomUUID(), content: 'Chào cả nhà' });

  assert.equal((await an.call('POST', `/communities/${id}/join`)).json.membership, 'PENDING');
  assert.equal((await an.call('GET', `/communities/${id}/chat`)).status, 403);
  // Kênh trả 404 để người ngoài không biết kênh có tồn tại (F09)
  assert.equal((await an.call('GET', `/channels/${channelId}/messages`)).status, 404);
  assert.equal((await send()).status, 404);

  assert.equal((await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { status: 'ACTIVE' })).status, 200);
  assert.equal((await an.call('GET', `/communities/${id}/chat`)).status, 200);
  const sent = await send();
  assert.equal(sent.status, 201, sent.text);
  assert.ok((await lan.call('GET', `/channels/${channelId}/messages`)).text.includes('Chào cả nhà'));
});
