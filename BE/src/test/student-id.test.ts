import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studentIdFromEmail } from '../utils/student-id.js';

test('AC-F14b-16: chỉ lấy MSSV khi phần trước @ toàn chữ số', () => {
  assert.equal(studentIdFromEmail('22520001@gm.uit.edu.vn'), '22520001');
  for (const name of ['an.nguyen', 'an2004', '22520001.an', '12345', '1234567890123']) {
    assert.equal(studentIdFromEmail(`${name}@gm.uit.edu.vn`), null, name);
  }
});
