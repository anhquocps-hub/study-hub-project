import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCursor, encodeCursor, toPage, parseLimit } from '../utils/cursor.js';
import { BadRequestError } from '../utils/errors.js';

test('encode → decode giữ nguyên createdAt và id', () => {
  const at = new Date('2026-11-01T10:00:00.000Z');
  const decoded = decodeCursor(encodeCursor({ createdAt: at, id: 'abc' }));
  assert.deepEqual(decoded, { createdAt: at.toISOString(), id: 'abc' });
});

test('cursor rỗng → null, cursor rác → BadRequestError', () => {
  assert.equal(decodeCursor(undefined), null);
  assert.equal(decodeCursor(''), null);
  assert.throws(() => decodeCursor('không-phải-base64-json'), BadRequestError);
});

test('toPage cắt phần thừa và trả nextCursor khi còn trang sau', () => {
  const rows = [3, 2, 1].map((n) => ({ id: `id${n}`, createdAt: new Date(2026, 0, n) }));
  const page = toPage(rows, 2);
  assert.equal(page.items.length, 2);
  assert.notEqual(page.nextCursor, null);
  assert.equal(toPage(rows, 3).nextCursor, null);
});

const limitCases: Array<[unknown, number]> = [
  [undefined, 20], // không gửi ?limit
  ['abc', 20], // rác
  [-1, 20], // âm
  [0, 20], // biên dưới: 0 không hợp lệ
  [1, 1], // biên dưới: nhỏ nhất hợp lệ
  ['20', 20], // URL luôn gửi chuỗi
  [2.5, 20], // không phải số nguyên
  [50, 50], // biên trên: lớn nhất hợp lệ
  [51, 50], // biên trên + 1: bị chặn về 50
];

for (const [raw, expected] of limitCases) {
  test(`parseLimit(${JSON.stringify(raw)}) → ${expected}`, () => {
    assert.equal(parseLimit(raw), expected);
  });
}

test('cursor đúng base64 nhưng sai nội dung → BadRequestError', () => {
  const noDate = Buffer.from(JSON.stringify({ id: 'abc' })).toString('base64url');
  const badDate = Buffer.from(JSON.stringify({ createdAt: 'hôm qua', id: 'abc' })).toString('base64url');
  assert.throws(() => decodeCursor(noDate), BadRequestError);
  assert.throws(() => decodeCursor(badDate), BadRequestError);
});

test('toPage với danh sách rỗng', () => {
  assert.deepEqual(toPage([], 20), { items: [], nextCursor: null });
});