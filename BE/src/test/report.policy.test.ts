import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ReportStatus } from '@prisma/client';
import { allowedActions, canTransition } from '../policies/report.policy.js';

test('chuyển trạng thái report', () => {
  assert.equal(canTransition('PENDING', 'REVIEWED'), true);
  assert.equal(canTransition('PENDING', 'RESOLVED'), true);
  assert.equal(canTransition('REVIEWED', 'REJECTED'), true);
  assert.equal(canTransition('RESOLVED', 'PENDING'), false);
  assert.equal(canTransition('REJECTED', 'RESOLVED'), false);
});

test('hành động xử lý phải hợp với loại đối tượng', () => {
  assert.deepEqual(allowedActions('USER'), ['NONE', 'BAN_USER']);
  assert.deepEqual(allowedActions('POST'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
  assert.deepEqual(allowedActions('SPACE'), ['NONE', 'CLOSE_SPACE']);
});

// ---- Phần bạn tự thêm: bảng chuyển trạng thái đầy đủ 4 × 4 = 16 trường hợp ----

const STATUSES: ReportStatus[] = ['PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED'];
const VALID = [
    'PENDING → REVIEWED',
    'PENDING → RESOLVED',
    'PENDING → REJECTED',
    'REVIEWED → RESOLVED',
    'REVIEWED → REJECTED',
];

for (const from of STATUSES) {
  for (const to of STATUSES) {
    const name = `${from} → ${to}`;
    const expected = VALID.includes(name);
    test(`${name}: ${expected ? 'được' : 'không được'}`, () => {
      assert.equal(canTransition(from, to), expected);
    });
  }
}

test('COMMENT có cùng hành động với POST', () => {
  assert.deepEqual(allowedActions('COMMENT'), ['NONE', 'REMOVE_CONTENT', 'BAN_USER']);
});
