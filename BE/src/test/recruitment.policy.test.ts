import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canOwnerSetStatus,
  joinRequestBlocker,
  spaceNameFor,
  statusAfterMemberAdded,
} from '../policies/recruitment.policy.js';

test('đủ chỗ thì FULL, CLOSED giữ nguyên CLOSED', () => {
  assert.equal(statusAfterMemberAdded('RECRUITING', 1, 2), 'RECRUITING');
  assert.equal(statusAfterMemberAdded('RECRUITING', 2, 2), 'FULL');
  assert.equal(statusAfterMemberAdded('CLOSED', 2, 2), 'CLOSED');
});

test('owner chỉ được đóng/mở lại, không tự đặt FULL; không mở lại khi đã đủ người', () => {
  assert.equal(canOwnerSetStatus('RECRUITING', 'CLOSED', { accepted: 0, max: 2 }), true);
  assert.equal(canOwnerSetStatus('FULL', 'CLOSED', { accepted: 2, max: 2 }), true);
  assert.equal(canOwnerSetStatus('CLOSED', 'RECRUITING', { accepted: 1, max: 2 }), true);
  assert.equal(canOwnerSetStatus('CLOSED', 'RECRUITING', { accepted: 2, max: 2 }), false);
  assert.equal(canOwnerSetStatus('RECRUITING', 'FULL', { accepted: 0, max: 2 }), false);
});

test('lý do chặn gửi Join Request', () => {
  const base = { status: 'RECRUITING' as const, ownerId: 'a', userId: 'b', existing: null, isMember: false };
  assert.equal(joinRequestBlocker(base), null);
  assert.equal(joinRequestBlocker({ ...base, userId: 'a' }), 'OWNER');
  assert.equal(joinRequestBlocker({ ...base, status: 'FULL' }), 'NOT_RECRUITING');
  assert.equal(joinRequestBlocker({ ...base, existing: 'PENDING' }), 'ALREADY_PENDING');
  assert.equal(joinRequestBlocker({ ...base, existing: 'REJECTED' }), 'REJECTED_BEFORE');
  assert.equal(joinRequestBlocker({ ...base, existing: 'CANCELLED' }), null);
  assert.equal(joinRequestBlocker({ ...base, isMember: true }), 'ALREADY_MEMBER');
});

test('tên Space lấy từ tên project hoặc môn + lớp', () => {
  assert.equal(spaceNameFor({ project: { projectName: 'Expense Tracker' }, studyGroup: null }), 'Expense Tracker');
  assert.equal(
    spaceNameFor({ project: null, studyGroup: { subjectName: 'Cơ sở dữ liệu', classCode: 'DB01' } }),
    'Cơ sở dữ liệu · DB01',
  );
  assert.equal(spaceNameFor({ project: null, studyGroup: { subjectName: 'CSDL', classCode: null } }), 'Nhóm học CSDL');
});

test('biên của số chỗ: vượt quá max vẫn là FULL', () => {
  assert.equal(statusAfterMemberAdded('RECRUITING', 3, 2), 'FULL');
});

test('đặt lại đúng trạng thái hiện tại là không hợp lệ', () => {
  assert.equal(canOwnerSetStatus('RECRUITING', 'RECRUITING', { accepted: 0, max: 2 }), false);
  assert.equal(canOwnerSetStatus('CLOSED', 'CLOSED', { accepted: 0, max: 2 }), false);
});

test('khi nhiều lý do cùng đúng, lý do ưu tiên cao hơn thắng', () => {
  const base = { status: 'RECRUITING' as const, ownerId: 'a', userId: 'b', existing: null, isMember: false };
  // owner xem bài đã FULL của chính mình → OWNER, không phải NOT_RECRUITING
  assert.equal(joinRequestBlocker({ ...base, userId: 'a', status: 'FULL' }), 'OWNER');
  // thành viên xem bài đã FULL → ALREADY_MEMBER
  assert.equal(joinRequestBlocker({ ...base, isMember: true, status: 'FULL' }), 'ALREADY_MEMBER');
  // request cũ đã ACCEPTED cũng tính là thành viên
  assert.equal(joinRequestBlocker({ ...base, existing: 'ACCEPTED' }), 'ALREADY_MEMBER');
  // bài đã đóng thì báo "không còn tuyển", dù đang có request PENDING
  assert.equal(joinRequestBlocker({ ...base, status: 'CLOSED', existing: 'PENDING' }), 'NOT_RECRUITING');
});