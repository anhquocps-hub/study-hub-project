import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedActions, canTransition, isOpenReport, reportBlocker } from '../policies/report.policy.js';

test('chuyển trạng thái report', () => {
  assert.equal(canTransition('PENDING', 'REVIEWED'), true);
  assert.equal(canTransition('PENDING', 'RESOLVED'), true);
  assert.equal(canTransition('REVIEWED', 'REJECTED'), true);
  assert.equal(canTransition('REVIEWED', 'PENDING'), false);
  assert.equal(canTransition('RESOLVED', 'PENDING'), false);
  assert.equal(canTransition('REJECTED', 'RESOLVED'), false);
});

test('hành động xử lý phải hợp với loại đối tượng', () => {
  assert.deepEqual(allowedActions('USER'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('POST'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('COMMENT'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('SPACE'), ['NONE', 'CLOSE_SPACE']);
});

test('BR-F12-03: báo cáo mở là PENDING hoặc REVIEWED', () => {
  assert.equal(isOpenReport('PENDING'), true);
  assert.equal(isOpenReport('REVIEWED'), true);
  assert.equal(isOpenReport('RESOLVED'), false);
  assert.equal(isOpenReport('REJECTED'), false);
});

test('BR-F12-02, BR-F12-04: không tự báo cáo, lý do OTHER cần mô tả', () => {
  const base = { reporterId: 'a', ownerId: 'b', reason: 'SPAM', description: '' };
  assert.equal(reportBlocker(base), null);
  assert.equal(reportBlocker({ ...base, ownerId: 'a' }), 'SELF');
  assert.equal(reportBlocker({ ...base, reason: 'OTHER', description: '   ' }), 'OTHER_REQUIRES_DESCRIPTION');
  assert.equal(reportBlocker({ ...base, reason: 'OTHER', description: 'Nội dung sai sự thật' }), null);
});
