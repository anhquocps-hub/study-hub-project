import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBanExpired, isBanned, statusChange } from '../policies/user.policy.js';

const now = new Date('2026-12-23T10:00:00.000Z');
const past = new Date('2026-12-22T10:00:00.000Z');
const future = new Date('2026-12-30T10:00:00.000Z');

test('BR-F12-16: khóa tạm thời hết hạn thì không còn bị khóa, khóa vĩnh viễn thì không hết', () => {
  assert.equal(isBanExpired({ status: 'BANNED', bannedUntil: past }, now), true);
  assert.equal(isBanned({ status: 'BANNED', bannedUntil: past }, now), false);
  assert.equal(isBanned({ status: 'BANNED', bannedUntil: future }, now), true);
  assert.equal(isBanned({ status: 'BANNED', bannedUntil: null }, now), true);
  assert.equal(isBanExpired({ status: 'BANNED', bannedUntil: null }, now), false);
  assert.equal(isBanned({ status: 'ACTIVE', bannedUntil: null }, now), false);
  assert.equal(isBanned({ status: 'BANNED', bannedUntil: now }, now), false);
});

test('BR-F12-15: tạm khóa N ngày, khóa vĩnh viễn và mở khóa', () => {
  assert.deepEqual(statusChange('BANNED', 7, now), { status: 'BANNED', bannedUntil: new Date('2026-12-30T10:00:00.000Z') });
  assert.deepEqual(statusChange('BANNED', undefined, now), { status: 'BANNED', bannedUntil: null });
  assert.deepEqual(statusChange('ACTIVE', undefined, now), { status: 'ACTIVE', bannedUntil: null });
  assert.equal(statusChange('ACTIVE', 7, now), 'DURATION_WITHOUT_BAN');
  assert.equal(statusChange('BANNED', 0, now), 'DURATION_OUT_OF_RANGE');
  assert.equal(statusChange('BANNED', 31, now), 'DURATION_OUT_OF_RANGE');
  assert.equal(statusChange('BANNED', 1.5, now), 'DURATION_OUT_OF_RANGE');
});
