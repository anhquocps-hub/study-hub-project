import {test} from 'node:test';
import assert from 'node:assert/strict';
import {an,binh,lan,newCommunity} from './helpers.js';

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

test('SCHOOL_ONLY: sinh viên trường khác -> 403',async ()=>{
    const id = await newCommunity('School',{visibility:'SCHOOL_ONLY',universityId:'hcmute'});
    assert.equal((await binh.call('POST',`/communities/${id}/join`)).status,403);
    assert.equal((await an.call('POST',`/communities/${id}/join`)).status,200);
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
  assert.equal(res.text.includes('@example.com'), false);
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
