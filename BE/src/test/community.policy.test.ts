import { test } from 'node:test';
import assert from 'node:assert/strict';
import { communityJoinBlocker, canReadChat, communityStatusAfter } from '../policies/community.policy.js';

test('SCHOOL_ONLY chỉ nhận sinh viên cùng trường', () => {
    const community = { visibility: 'SCHOOL_ONLY' as const, universityId: 'hcmute' };
    assert.equal(communityJoinBlocker(community, { universityId: 'hcmute', status: null }), null);
    assert.equal(communityJoinBlocker(community, {universityId: 'uit', status: null }), 'OTHER_SCHOOL');

    const noSchool = {visibility:'SCHOOL_ONLY' as const, universityId:null};
    assert.equal(communityJoinBlocker(noSchool, { universityId: null, status: null }), 'OTHER_SCHOOL');
});

test('BANNED không được tham gia kể cả public', () => {
    const community = { visibility: 'PUBLIC' as const, universityId: null };
    assert.equal(communityJoinBlocker(community, { universityId: null, status: 'BANNED' }), 'BANNED');
    assert.equal(communityJoinBlocker(community, { universityId: 'hcmute', status: 'BANNED' }), 'BANNED');
    assert.equal(communityJoinBlocker(community, { universityId: null, status: null }), null);
});

test('cộng đồng PRIVATE: chỉ thành viên đọc được chat, người đang chờ duyệt thì không', () => {
    const community = { visibility: 'PRIVATE' as const, canJoin: true };
    assert.equal(canReadChat({ ...community, membership: 'MEMBER' }), true);
    assert.equal(canReadChat({ ...community, membership: 'PENDING' }), false);
    assert.equal(canReadChat({ ...community, membership: 'NONE' }), false);
});
test('BR-F12-11: admin đổi trạng thái cộng đồng đúng thứ tự', () => {
  assert.equal(communityStatusAfter('approve', 'PENDING_APPROVAL'), 'ACTIVE');
  assert.equal(communityStatusAfter('reject', 'PENDING_APPROVAL'), 'REJECTED');
  assert.equal(communityStatusAfter('approve', 'ACTIVE'), null);
  assert.equal(communityStatusAfter('archive', 'ACTIVE'), 'ARCHIVED');
  assert.equal(communityStatusAfter('archive', 'PENDING_APPROVAL'), null);
  assert.equal(communityStatusAfter('restore', 'ARCHIVED'), 'ACTIVE');
  assert.equal(communityStatusAfter('restore', 'REJECTED'), null);
});
