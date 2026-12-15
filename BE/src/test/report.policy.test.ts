import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedActions, canTransition } from '../policies/report.policy.js';

test('chuyển trạng thái report', () => {
  assert.equal(canTransition('PENDING', 'REVIEWED'), true);
  assert.equal(canTransition('PENDING', 'RESOLVED'), true);
  assert.equal(canTransition('REVIEWED', 'REJECTED'), true);
  assert.equal(canTransition('REVIEWED', 'PENDING'), false);
  assert.equal(canTransition('RESOLVED', 'PENDING'), false);
  assert.equal(canTransition('REJECTED', 'RESOLVED'), false);
});

test('hành động xử lý phải hợp với loại đối tượng', () => {
  assert.deepEqual(allowedActions('USER'), ['NONE', 'BAN_USER']);
  assert.deepEqual(allowedActions('POST'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('COMMENT'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('SPACE'), ['NONE', 'CLOSE_SPACE']);
});
