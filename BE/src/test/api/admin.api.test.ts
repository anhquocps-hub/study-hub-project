import { test } from 'node:test';
import assert from 'node:assert/strict';
import { an, lan, send, signUp, signUpAdmin } from './helpers.js';

const admin = await signUpAdmin();

const ENDPOINTS = [
  ['GET', '/admin/stats'],
  ['GET', '/admin/reports'],
  ['GET', '/admin/reports/abc'],
  ['PATCH', '/admin/reports/abc'],
  ['GET', '/admin/communities'],
  ['PATCH', '/admin/communities/abc/review'],
  ['GET', '/admin/spaces'],
  ['POST', '/admin/spaces/abc/close'],
];

test('mọi API /admin: chưa đăng nhập → 401, người dùng thường → 403', async () => {
  for (const [method, path] of ENDPOINTS) {
    assert.equal((await send(method, path)).status, 401, `${method} ${path}`);
    assert.equal((await lan.call(method, path)).status, 403, `${method} ${path}`);
  }
});

/** Người này báo cáo người kia, trả về id của báo cáo. */
async function report(from: typeof lan, targetId: string) {
  const res = await from.call('POST', '/reports', { targetType: 'USER', targetId, reason: 'SPAM' });
  assert.equal(res.status, 201, res.text);
  return res.json.id as string;
}

test('RESOLVED + BAN_USER: người bị báo cáo mất quyền truy cập, báo cáo của người khác cũng được đóng', async () => {
  const target = await signUp('target', 'uit');
  const first = await report(lan, target.id);
  const second = await report(an, target.id);

  const res = await admin.call('PATCH', `/admin/reports/${first}`, { status: 'RESOLVED', action: 'BAN_USER' });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.target.status, 'BANNED');
  assert.equal((await target.call('GET', '/auth/me')).status, 403);
  assert.equal((await admin.call('GET', `/admin/reports/${second}`)).json.status, 'RESOLVED');
});

test('không khóa được Admin khác → 403, báo cáo vẫn PENDING', async () => {
  const otherAdmin = await signUpAdmin();
  const id = await report(lan, otherAdmin.id);
  const res = await admin.call('PATCH', `/admin/reports/${id}`, { status: 'RESOLVED', action: 'BAN_USER' });
  assert.equal(res.status, 403);
  assert.equal((await otherAdmin.call('GET', '/auth/me')).status, 200);
  assert.equal((await admin.call('GET', `/admin/reports/${id}`)).json.status, 'PENDING');
});

test('hai Admin xử lý cùng một báo cáo cùng lúc → chỉ một quyết định có hiệu lực', async () => {
  // Khởi động: 10 request song song để server mở sẵn nhiều kết nối database.
  await Promise.all(Array.from({ length: 10 }, () => admin.call('GET', '/admin/stats')));
  const target = await signUp('target', 'uit');
  const id = await report(lan, target.id);
  const results = await Promise.all([
    admin.call('PATCH', `/admin/reports/${id}`, { status: 'RESOLVED', action: 'BAN_USER' }),
    admin.call('PATCH', `/admin/reports/${id}`, { status: 'REJECTED' }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});
