import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const SHOTS = process.env.SHOTS_DIR;

/** Chụp ảnh để soát giao diện khi chạy tay (SHOTS_DIR=...); CI không đặt biến này nên bỏ qua. */
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Ảnh PNG thật (dải màu ngang) để trình duyệt tải và cắt được. */
function png(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bit, RGB
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) rows.set([Math.round((x / width) * 255), 120, 200], row + 1 + x * 3);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function chooseImage(page: Page, button: string, name: string, width: number, height: number) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: png(width, height) });
}

/**
 * Kịch bản F — hồ sơ cá nhân (BR-F02-10):
 * A đổi ảnh đại diện (cắt ảnh) → avatar trên header đổi ngay → đổi ảnh bìa → lưu một bài, xem ở tab "Đã lưu"
 * → B mở hồ sơ của A thấy ảnh mới, không có tab "Đã lưu" → A gỡ ảnh đại diện.
 */
test('Kịch bản F — ảnh đại diện, ảnh bìa và tab Đã lưu trong hồ sơ', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'A', id, errors));
  const b = await registerStudent(browser, 'B', id, errors);
  const avatarName = `Ảnh đại diện của ${a.name}`;
  let aId = '';

  await test.step('A đổi ảnh đại diện: cắt, lưu, header đổi ngay', async () => {
    await a.page.goto('/profile/me');
    await chooseImage(a.page, 'Đổi ảnh đại diện', 'chan-dung.png', 900, 600);
    const dialog = a.page.getByRole('dialog', { name: 'Cắt ảnh đại diện' });
    await expect(dialog.getByRole('button', { name: 'Lưu ảnh' })).toBeEnabled();
    await dialog.getByRole('slider', { name: 'Phóng to' }).fill('1.5');
    await dialog.getByRole('group', { name: /Vùng cắt ảnh/ }).press('ArrowRight');
    await shot(a.page, 'f1-crop-avatar');
    const saved = a.page.waitForResponse((r) => r.url().endsWith('/profiles/me/avatar') && r.request().method() === 'PUT');
    await dialog.getByRole('button', { name: 'Lưu ảnh' }).click();
    const res = await saved;
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { userId: string; avatarUrl: string };
    aId = body.userId;
    expect(body.avatarUrl).toMatch(/^\/files\/profile\/.+\.webp$/);
    await expect(dialog).toBeHidden();
    await expect(a.page.locator(`img[alt="${avatarName}"]`)).toHaveAttribute('src', new RegExp(body.avatarUrl));
    // Avatar trên header (trang có thanh điều hướng) cũng là ảnh mới
    await a.page.goto('/');
    await expect(a.page.getByRole('banner').locator(`img[alt="${avatarName}"]`)).toHaveAttribute('src', new RegExp(body.avatarUrl));
    await a.page.goto('/profile/me');
  });

  await test.step('A đổi ảnh bìa tỉ lệ 3:1', async () => {
    await chooseImage(a.page, 'Đổi ảnh bìa', 'bia.png', 1600, 900);
    const dialog = a.page.getByRole('dialog', { name: 'Cắt ảnh bìa' });
    await dialog.getByRole('button', { name: 'Lưu ảnh' }).click();
    await expect(dialog).toBeHidden();
    await expect(a.page.locator('img[src*="/files/profile/"]').first()).toBeVisible();
    await shot(a.page, 'f2-profile');
  });

  await test.step('A lưu một bài trên bảng tin, mở "Bài đã lưu" từ menu avatar', async () => {
    await a.page.goto('/');
    const first = a.page.getByRole('article').first();
    await first.getByRole('button', { name: 'Lưu bài viết' }).click();
    await expect(first.getByRole('button', { name: /Bỏ lưu|Lưu bài viết/ })).toHaveAttribute('aria-pressed', 'true');
    await a.page.getByRole('banner').getByRole('button', { name: new RegExp(a.name) }).click();
    await a.page.getByRole('menuitem', { name: 'Bài đã lưu' }).click();
    await expect(a.page).toHaveURL(/\/profile\/me\?tab=saved$/);
    await expect(a.page.getByRole('tab', { name: 'Đã lưu' })).toHaveAttribute('aria-selected', 'true');
    await expect(a.page.getByRole('tabpanel').getByRole('article')).toHaveCount(1);
    await shot(a.page, 'f3-saved-tab');
  });

  await test.step('B xem hồ sơ A: thấy ảnh mới, không có tab Đã lưu và nút đổi ảnh', async () => {
    await b.page.goto(`/users/${aId}`);
    await expect(b.page.getByRole('heading', { name: a.name })).toBeVisible();
    await expect(b.page.locator(`main img[alt="${avatarName}"]`)).toBeVisible();
    await expect(b.page.getByRole('tab', { name: 'Đã lưu' })).toHaveCount(0);
    await expect(b.page.getByRole('button', { name: 'Đổi ảnh đại diện' })).toHaveCount(0);
    await b.page.getByRole('tab', { name: 'Bài viết' }).click();
    await expect(b.page.getByRole('heading', { name: `${a.name} chưa có bài viết nào bạn xem được` })).toBeVisible();
  });

  await test.step('A gỡ ảnh đại diện', async () => {
    await a.page.goto('/profile/me');
    await a.page.getByRole('button', { name: 'Đổi ảnh đại diện' }).click();
    await a.page.getByRole('menuitem', { name: 'Gỡ ảnh' }).click();
    await a.page.getByRole('alertdialog', { name: 'Gỡ ảnh đại diện?' }).getByRole('button', { name: 'Gỡ ảnh' }).click();
    await expect(a.page.locator(`img[alt="${avatarName}"]`)).toHaveCount(0);
    await expect(a.page.getByRole('img', { name: avatarName }).first()).toBeVisible(); // chữ cái đầu (role=img)
  });

  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
