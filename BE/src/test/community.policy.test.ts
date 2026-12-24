import { test } from 'node:test';
import assert from 'node:assert/strict';
import { communityCreateRule, communityJoinBlocker, canReadChat, communityStatusAfter } from '../policies/community.policy.js';

test('SCHOOL_ONLY chỉ nhận sinh viên cùng trường đã xác minh (BR-F14-05)', () => {
    const community = { visibility: 'SCHOOL_ONLY' as const, universityId: 'hcmute' };
    const verified = { universityId: 'hcmute', schoolVerified: true, status: null };
    assert.equal(communityJoinBlocker(community, verified), null);
    assert.equal(communityJoinBlocker(community, { ...verified, schoolVerified: false }), 'NOT_VERIFIED');
    assert.equal(communityJoinBlocker(community, { universityId: 'uit', schoolVerified: true, status: null }), 'OTHER_SCHOOL');
    assert.equal(communityJoinBlocker(community, { universityId: null, schoolVerified: false, status: null, isAdmin: true }), null);

    const noSchool = { visibility: 'SCHOOL_ONLY' as const, universityId: null };
    assert.equal(communityJoinBlocker(noSchool, { universityId: null, schoolVerified: false, status: null }), 'OTHER_SCHOOL');
});

test('BANNED không được tham gia kể cả public', () => {
    const community = { visibility: 'PUBLIC' as const, universityId: null };
    const viewer = { universityId: null, schoolVerified: false };
    assert.equal(communityJoinBlocker(community, { ...viewer, status: 'BANNED' }), 'BANNED');
    assert.equal(communityJoinBlocker(community, { ...viewer, isAdmin: true, status: 'BANNED' }), 'BANNED');
    assert.equal(communityJoinBlocker(community, { ...viewer, status: null }), null);
});

test('BR-F14-06: loại UNIVERSITY chỉ admin tạo; cộng đồng gắn trường cần xác minh và chờ duyệt', () => {
    const user = { role: 'USER' as const, universityId: 'uit', schoolVerified: true };
    assert.deepEqual(communityCreateRule({ type: 'UNIVERSITY', universityId: 'uit' }, user), { blocker: 'UNIVERSITY_ADMIN_ONLY' });
    assert.deepEqual(communityCreateRule({ type: 'SUBJECT', universityId: 'uit' }, user), { status: 'PENDING_APPROVAL' });
    assert.deepEqual(communityCreateRule({ type: 'SUBJECT', universityId: 'hcmus' }, user), { blocker: 'NOT_VERIFIED' });
    assert.deepEqual(communityCreateRule({ type: 'SUBJECT', universityId: 'uit' }, { ...user, schoolVerified: false }), { blocker: 'NOT_VERIFIED' });
    assert.deepEqual(communityCreateRule({ type: 'INTEREST' }, { ...user, schoolVerified: false }), { status: 'ACTIVE' });
    assert.deepEqual(communityCreateRule({ type: 'UNIVERSITY', universityId: 'uit' }, { ...user, role: 'ADMIN' }), { status: 'ACTIVE' });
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
