import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { PROFILE_DIR } from '../../services/profile-media.service.js';
import { an, API, binh, send } from './helpers.js';

// BR-F02-10: ảnh đại diện và ảnh bìa hồ sơ.

type User = typeof an;

async function put(user: User, kind: 'avatar' | 'cover', fileName: string, type: string, bytes = 1024) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), fileName);
  const res = await fetch(`${API}/profiles/me/${kind}`, { method: 'PUT', headers: { cookie: user.cookie }, body: form });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
}

const onDisk = (url: string) => existsSync(path.join(PROFILE_DIR, path.basename(url)));

test('AC-F02-08: đặt ảnh đại diện: hồ sơ trả URL mới, người khác thấy, đổi ảnh thì file cũ bị xóa', async () => {
  const first = await put(an, 'avatar', 'mat.png', 'image/png');
  assert.equal(first.status, 200, first.text);
  const firstUrl = first.json.avatarUrl as string;
  assert.match(firstUrl, /^\/files\/profile\/[0-9a-f-]{36}\.png$/);
  assert.ok(onDisk(firstUrl));

  const seen = await binh.call('GET', `/profiles/${an.id}`);
  assert.equal(seen.json.avatarUrl, firstUrl);
  const file = await fetch(API + firstUrl);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');

  const second = await put(an, 'avatar', 'mat-moi.webp', 'image/webp');
  assert.equal(second.status, 200, second.text);
  assert.notEqual(second.json.avatarUrl, firstUrl);
  assert.ok(!onDisk(firstUrl), 'file ảnh cũ phải bị xóa');

  const removed = await an.call('DELETE', '/profiles/me/avatar');
  assert.equal(removed.status, 200);
  assert.equal(removed.json.avatarUrl, null);
  assert.ok(!onDisk(second.json.avatarUrl));
  assert.equal((await an.call('DELETE', '/profiles/me/avatar')).status, 200, 'gỡ khi chưa có ảnh vẫn 200');
});

test('ảnh bìa: đặt và gỡ độc lập với ảnh đại diện', async () => {
  const avatar = await put(binh, 'avatar', 'a.jpg', 'image/jpeg');
  const cover = await put(binh, 'cover', 'bia.jpg', 'image/jpeg');
  assert.equal(cover.status, 200, cover.text);
  assert.match(cover.json.coverUrl, /^\/files\/profile\/.+\.jpg$/);
  assert.equal(cover.json.avatarUrl, avatar.json.avatarUrl);

  const removed = await binh.call('DELETE', '/profiles/me/cover');
  assert.equal(removed.json.coverUrl, null);
  assert.equal(removed.json.avatarUrl, avatar.json.avatarUrl);
  await binh.call('DELETE', '/profiles/me/avatar');
});

test('AC-F02-09: từ chối GIF, file không phải ảnh, sai đuôi, quá 5 MB, thiếu file, chưa đăng nhập', async () => {
  for (const [name, type] of [
    ['dong.gif', 'image/gif'],
    ['cv.pdf', 'application/pdf'],
    ['gia.png', 'image/jpeg'],
  ]) {
    const res = await put(an, 'avatar', name, type);
    assert.equal(res.status, 400, `${name}: ${res.text}`);
    assert.match(res.json.message, /JPEG, PNG hoặc WebP/);
  }
  const big = await put(an, 'cover', 'to.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1);
  assert.equal(big.status, 400);
  assert.equal(big.json.message, 'Ảnh vượt quá 5 MB.');

  const empty = await fetch(`${API}/profiles/me/avatar`, { method: 'PUT', headers: { cookie: an.cookie }, body: new FormData() });
  assert.equal(empty.status, 400);

  assert.equal((await send('DELETE', '/profiles/me/avatar')).status, 401);
  const anon = await fetch(`${API}/profiles/me/cover`, { method: 'PUT', body: new FormData() });
  assert.equal(anon.status, 401);
  assert.equal((await an.call('GET', '/profiles/me')).json.avatarUrl, null, 'ảnh lỗi không được ghi vào hồ sơ');
});
