import {test} from 'node:test';
import assert from 'node:assert/strict';
import {an,binh,lan,newCommunity,newSchoolCommunity,unverifySchool,verifySchool} from './helpers.js';

test('tham gia ->200, tham gia lần 2 -> 409 và số thành viên giữ nguyên',async ()=>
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

test('SCHOOL_ONLY: trường khác -> 403, cùng trường chưa xác minh -> 403 SCHOOL_NOT_VERIFIED, xác minh xong -> 200 (BR-F14-05)',async ()=>{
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

test('moderator không kick được owner → 403', async () => {
  const id = await newCommunity('Kick');
  await an.call('POST', `/communities/${id}/join`);
  const promoted = await lan.call('PATCH', `/communities/${id}/members/${an.id}`, { role: 'MODERATOR' });
  assert.equal(promoted.status, 200);
  assert.equal((await an.call('DELETE', `/communities/${id}/members/${lan.id}`)).status, 403);
});

test('danh sách thành viên không lộ email và mật khẩu', async () => {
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
