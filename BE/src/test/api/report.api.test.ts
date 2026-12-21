import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, binh, lan } from './helpers.js';

test('báo cáo người dùng → 201, báo cáo lại khi admin chưa xử lý → 409', async () => {
  const body = { targetType: 'USER', targetId: an.id, reason: 'SPAM' };
  const first = await lan.call('POST', '/reports', body);
  assert.equal(first.status, 201, first.text);
  assert.equal(first.json.status, 'PENDING');
  assert.equal((await lan.call('POST', '/reports', body)).status, 409);
});

test('không tự báo cáo chính mình → 400', async () => {
  const res = await binh.call('POST', '/reports', { targetType: 'USER', targetId: binh.id, reason: 'SPAM' });
  assert.equal(res.status, 400);
});

test('danh sách report của tôi không có report của người khác', async () => {
  await an.call('POST', '/reports', { targetType: 'USER', targetId: lan.id, reason: 'SCAM' });
  const res = await binh.call('GET', '/me/reports');
  assert.equal(res.status, 200);
  assert.equal(res.json.items.some((r: { targetId: string }) => r.targetId === lan.id), false);
});

test('gửi 5 report giống nhau cùng lúc → chỉ 1 report được tạo', async () => {
  // Khởi động: 10 request song song để server mở sẵn nhiều kết nối database, nếu không các request sẽ xếp hàng.
  await Promise.all(Array.from({ length: 10 }, () => binh.call('GET', '/me/reports')));
  const body = { targetType: 'USER', targetId: lan.id, reason: 'HARASSMENT' };
  const results = await Promise.all([1, 2, 3, 4, 5].map(() => binh.call('POST', '/reports', body)));
  const codes = results.map((r) => r.status).sort();
  assert.deepEqual(codes, [201, 409, 409, 409, 409]);
});
