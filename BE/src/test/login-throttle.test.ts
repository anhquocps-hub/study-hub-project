import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLoopback, LoginThrottle, throttleConfigFromEnv } from '../policies/login-throttle.js';

const MIN = 60_000;
const config = { maxFails: 5, ipMaxFails: 8, windowMs: 15 * MIN, lockMs: 15 * MIN };

function setup() {
  let t = 1_000_000;
  const throttle = new LoginThrottle(config, () => t);
  return { throttle, advance: (ms: number) => (t += ms) };
}

const IP = '203.0.113.7';

test('BR-F01-11: sai 5 lần cùng email + IP thì khóa 15 phút; hết khóa thì thử lại được', () => {
  const { throttle, advance } = setup();
  for (let i = 0; i < 4; i++) throttle.recordFailure('A@x.vn', IP);
  assert.equal(throttle.lockedFor('a@x.vn', IP), 0, 'email không phân biệt hoa thường');
  assert.equal(throttle.remaining('a@x.vn', IP), 1);

  throttle.recordFailure('a@x.vn', IP);
  assert.equal(throttle.lockedFor('a@x.vn', IP), 15 * MIN);
  assert.equal(throttle.lockedFor('a@x.vn', '198.51.100.1'), 0, 'máy khác vẫn đăng nhập được');
  assert.equal(throttle.lockedFor('b@x.vn', IP), 0, 'email khác cùng máy vẫn thử được');

  advance(15 * MIN);
  assert.equal(throttle.lockedFor('a@x.vn', IP), 0);
  assert.equal(throttle.remaining('a@x.vn', IP), 5, 'mở khóa thì đếm lại từ đầu');
});

test('BR-F01-11: lần sai cũ hơn 15 phút không tính; đăng nhập đúng xóa bộ đếm', () => {
  const { throttle, advance } = setup();
  for (let i = 0; i < 4; i++) throttle.recordFailure('a@x.vn', IP);
  advance(16 * MIN);
  throttle.recordFailure('a@x.vn', IP);
  assert.equal(throttle.lockedFor('a@x.vn', IP), 0);
  assert.equal(throttle.remaining('a@x.vn', IP), 4);

  throttle.recordSuccess('a@x.vn', IP);
  assert.equal(throttle.remaining('a@x.vn', IP), 5);
});

test('BR-F01-11: một IP sai nhiều lần trên nhiều email thì khóa cả IP; loopback không bị khóa theo IP', () => {
  const { throttle } = setup();
  for (let i = 0; i < 8; i++) throttle.recordFailure(`u${i}@x.vn`, IP);
  assert.ok(throttle.lockedFor('khac@x.vn', IP) > 0);

  for (let i = 0; i < 8; i++) throttle.recordFailure(`u${i}@x.vn`, '127.0.0.1');
  assert.equal(throttle.lockedFor('khac@x.vn', '127.0.0.1'), 0);
  assert.ok(isLoopback('::1') && isLoopback('::ffff:127.0.0.1') && !isLoopback(IP));
});

test('sweep bỏ bộ đếm đã hết hạn; cấu hình đọc từ env, giá trị sai thì dùng mặc định', () => {
  const { throttle, advance } = setup();
  throttle.recordFailure('a@x.vn', IP);
  advance(16 * MIN);
  throttle.sweep();
  assert.equal(throttle.remaining('a@x.vn', IP), 5);

  assert.deepEqual(throttleConfigFromEnv({}), { maxFails: 5, ipMaxFails: 30, windowMs: 15 * MIN, lockMs: 15 * MIN });
  assert.equal(throttleConfigFromEnv({ LOGIN_MAX_FAILS: '3', LOGIN_LOCK_MINUTES: 'abc' }).maxFails, 3);
  assert.equal(throttleConfigFromEnv({ LOGIN_LOCK_MINUTES: '-1' }).lockMs, 15 * MIN);
});
