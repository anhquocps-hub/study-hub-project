import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterCursor, decodeCursor, encodeCursor, toPage, parseLimit } from '../utils/cursor.js';
import { BadRequestError } from '../utils/errors.js';

test('encode → decode giữ nguyên createdAt và id', () => {
  const at = new Date('2026-11-01T10:00:00.000Z');
  const decoded = decodeCursor(encodeCursor({ createdAt: at, id: 'abc' }));
  assert.deepEqual(decoded, { createdAt: at.toISOString(), id: 'abc' });
});

test('cursor rỗng → null, cursor rác → BadRequestError', () => {
  const badDate = Buffer.from(JSON.stringify({ createdAt: 'hôm qua', id: 'abc' })).toString('base64url');
  assert.equal(decodeCursor(undefined), null);
  assert.equal(decodeCursor(''), null);
  assert.throws(() => decodeCursor('không-phải-base64-json'), BadRequestError);
  assert.throws(() => decodeCursor(badDate), BadRequestError);
});

test('toPage cắt phần thừa và trả nextCursor khi còn trang sau', () => {
  const rows = [3, 2, 1].map((n) => ({ id: `id${n}`, createdAt: new Date(2026, 0, n) }));
  const page = toPage(rows, 2);
  assert.equal(page.items.length, 2);
  assert.notEqual(page.nextCursor, null);
  assert.equal(toPage(rows, 3).nextCursor, null);
  assert.deepEqual(toPage([], 20), { items: [], nextCursor: null });
});

test('parseLimit: mặc định 20, tối đa 50', () => {
  assert.equal(parseLimit(undefined), 20);
  assert.equal(parseLimit('abc'), 20);
  assert.equal(parseLimit(0), 20);
  assert.equal(parseLimit('50'), 50); // URL luôn gửi chuỗi
  assert.equal(parseLimit(51), 50);
});

test('afterCursor: lấy dòng cũ hơn, cùng thời điểm thì so id', () => {
  const at = new Date('2026-11-01T10:00:00.000Z');
  assert.deepEqual(afterCursor(null), {});
  assert.deepEqual(afterCursor({ createdAt: at.toISOString(), id: 'abc' }), {
    OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: 'abc' } }],
  });
});
