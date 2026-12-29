import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, unlink, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../db/client.js';
import { runCleanup } from '../../services/cleanup.service.js';
import { UPLOAD_DIR } from '../../services/upload.service.js';
import { RUN, lan } from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;
const onDisk = (storedName: string) => existsSync(path.join(UPLOAD_DIR, storedName));
const storedOf = (url: string) => url.replace('/files/', '');

async function upload(name: string) {
  const res = await lan.upload(name, 'image/png', 64);
  assert.equal(res.status, 201, res.text);
  return { id: res.json.id as string, stored: storedOf(res.json.url) };
}

test('BR-F04-17: dọn upload không gắn bài / tin quá 24 giờ và file lạc trên đĩa; giữ file đã gắn, file mới, ảnh hồ sơ', async () => {
  const [orphan, attached, fresh] = await Promise.all([upload('mo-coi.png'), upload('da-gan.png'), upload('moi.png')]);
  const post = await lan.call('POST', '/posts', { type: 'GENERAL', content: `Bài có ảnh ${RUN}`, attachmentIds: [attached.id] });
  assert.equal(post.status, 201, post.text);
  const old = new Date(Date.now() - 2 * DAY);
  await prisma.upload.updateMany({ where: { id: { in: [orphan.id, attached.id] } }, data: { createdAt: old } });

  const strayOld = `stray-old-${RUN}.png`;
  const strayNew = `stray-new-${RUN}.png`;
  const profileFile = path.join('profile', `keep-${RUN}.png`);
  await mkdir(path.join(UPLOAD_DIR, 'profile'), { recursive: true });
  for (const name of [strayOld, strayNew, profileFile]) await writeFile(path.join(UPLOAD_DIR, name), 'x');
  await utimes(path.join(UPLOAD_DIR, strayOld), old, old);
  await utimes(path.join(UPLOAD_DIR, profileFile), old, old);

  const result = await runCleanup();
  assert.ok(result.orphanUploads >= 1 && result.strayFiles >= 1, JSON.stringify(result));

  assert.equal(await prisma.upload.count({ where: { id: orphan.id } }), 0);
  assert.equal(onDisk(orphan.stored), false, 'file mồ côi bị xóa');
  assert.equal(onDisk(strayOld), false, 'file không có bản ghi bị xóa');
  assert.equal(onDisk(attached.stored), true, 'file đã gắn vào bài còn nguyên');
  assert.equal(onDisk(fresh.stored), true, 'file mới tải lên (chưa kịp đăng) còn nguyên');
  assert.equal(onDisk(strayNew), true, 'file lạc nhưng còn mới (có thể đang ghi) còn nguyên');
  assert.equal(onDisk(profileFile), true, 'không đụng tới thư mục ảnh hồ sơ');
  assert.equal((await lan.call('GET', `/posts/${post.json.id}`)).json.attachments.length, 1);
  await Promise.all([strayNew, profileFile].map((name) => unlink(path.join(UPLOAD_DIR, name))));
});

test('BR-F14b-03: xóa đăng ký chờ quá 24 giờ', async () => {
  const add = (name: string, createdAt: Date) =>
    prisma.signupChallenge.create({
      data: { signupTokenHash: `${name}-${RUN}`, email: `${name}-${RUN}@hcmute.edu.vn`, fullName: 'x', passwordHash: 'x', codeHash: 'x', expiresAt: createdAt, createdAt },
    });
  const [old, recent] = await Promise.all([add('old', new Date(Date.now() - 2 * DAY)), add('new', new Date())]);
  await runCleanup();
  assert.equal(await prisma.signupChallenge.count({ where: { id: old.id } }), 0);
  assert.equal(await prisma.signupChallenge.delete({ where: { id: recent.id } }).then((r) => r.id), recent.id);
});

test('BR-F04-17: xóa mã xác minh trường đã hết hạn quá một ngày, giữ mã còn mới', async () => {
  const base = { userId: lan.id, universityId: 'hcmute', email: `x-${RUN}@hcmute.edu.vn`, codeHash: 'x' };
  const [expired, recent] = await Promise.all([
    prisma.schoolEmailChallenge.create({ data: { ...base, expiresAt: new Date(Date.now() - 2 * DAY) } }),
    prisma.schoolEmailChallenge.create({ data: { ...base, expiresAt: new Date(Date.now() - 60_000) } }),
  ]);
  await runCleanup();
  assert.equal(await prisma.schoolEmailChallenge.count({ where: { id: expired.id } }), 0);
  assert.equal(await prisma.schoolEmailChallenge.count({ where: { id: recent.id } }), 1);
  await prisma.schoolEmailChallenge.delete({ where: { id: recent.id } });
});
