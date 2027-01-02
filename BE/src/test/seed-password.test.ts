import assert from 'node:assert/strict';
import test from 'node:test';
import { seedPassword, seedPasswordLabel } from '../db/seed-password.js';

test('máy dev dùng mật khẩu mẫu, hoặc SEED_PASSWORD nếu có', () => {
  assert.equal(seedPassword({}), 'demo1234');
  assert.equal(seedPassword({ SEED_PASSWORD: 'khac' }), 'khac');
});

test('production từ chối seed khi thiếu hoặc SEED_PASSWORD quá ngắn', () => {
  assert.throws(() => seedPassword({ NODE_ENV: 'production' }), /SEED_PASSWORD/);
  assert.throws(() => seedPassword({ NODE_ENV: 'production', SEED_PASSWORD: 'demo1234' }), /SEED_PASSWORD/);
  assert.equal(seedPassword({ NODE_ENV: 'production', SEED_PASSWORD: 'mat-khau-dai' }), 'mat-khau-dai');
});

test('không in mật khẩu tự đặt ra log', () => {
  assert.equal(seedPasswordLabel({ SEED_PASSWORD: 'mat-khau-dai' }), 'SEED_PASSWORD');
});
