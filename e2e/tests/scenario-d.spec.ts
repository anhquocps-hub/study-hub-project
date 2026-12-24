import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const SHOTS = process.env.SHOTS_DIR;

/** Chụp ảnh để soát giao diện khi chạy tay (SHOTS_DIR=...); CI không đặt biến này nên bỏ qua. */
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/**
 * Kịch bản D — tự tạo không gian nhóm và mời bằng link:
 * A tạo nhóm từ nút "+" ở thanh trái → tạo link mời → B mở link, tham gia → B nhắn tin, A thấy realtime
 * → nhóm hiện ở trang /spaces của B.
 */
test('Kịch bản D — tự tạo không gian nhóm, mời bằng link, chat', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'A', id, errors));
  const b = await registerStudent(browser, 'B', id, errors);
  const space = `Ôn thi CTDL ${id}`;

  await test.step('A tạo không gian nhóm từ thanh trái', async () => {
    await a.page.getByRole('button', { name: 'Tạo không gian nhóm' }).first().click();
    const dialog = a.page.getByRole('dialog', { name: 'Tạo không gian nhóm' });
    await dialog.getByLabel('Tên nhóm').fill(space);
    await dialog.getByLabel(/Mô tả/).fill('Ôn chương cây và đồ thị.');
    await dialog.getByRole('button', { name: 'Tạo nhóm' }).click();
    await expect(a.page).toHaveURL(/\/spaces\/[0-9a-f-]{36}$/);
    await expect(a.page.getByRole('link', { name: new RegExp(space) }).first()).toBeVisible();
  });

  let link = '';
  await test.step('A tạo link mời trong menu bánh răng', async () => {
    await a.page.getByRole('button', { name: 'Cài đặt' }).first().click();
    await a.page.getByRole('menuitem', { name: 'Mời thành viên' }).click();
    const dialog = a.page.getByRole('dialog', { name: `Mời vào ${space}` });
    await expect(dialog.getByText('Bạn chưa có bạn bè nào')).toBeVisible();
    await dialog.getByRole('button', { name: 'Tạo link mời' }).click();
    await dialog.getByRole('button', { name: /Tạo link/ }).click();
    link = await dialog.getByRole('textbox', { name: 'Link mời' }).first().inputValue();
    expect(link).toMatch(/\/join\/[\w-]+$/);
    await shot(a.page, 'd1-invite-link');
    await a.page.keyboard.press('Escape');
  });

  await test.step('B mở link, xem trước nhóm và tham gia', async () => {
    await b.page.goto(new URL(link).pathname);
    await expect(b.page.getByRole('heading', { name: space })).toBeVisible();
    await shot(b.page, 'd2-join');
    await b.page.getByRole('button', { name: 'Tham gia nhóm' }).click();
    await expect(b.page).toHaveURL(/\/spaces\/[0-9a-f-]{36}$/);
  });

  await test.step('B nhắn tin, A thấy ngay', async () => {
    const box = b.page.getByLabel(/Tin nhắn gửi vào/);
    await box.fill('Chào cả nhóm, mình vào rồi!');
    await box.press('Enter');
    await expect(a.page.locator('article', { hasText: 'Chào cả nhóm, mình vào rồi!' })).toBeVisible();
  });

  await test.step('Nhóm hiện ở trang /spaces của B, kèm tin gần nhất', async () => {
    await b.page.goto('/spaces');
    const card = b.page.getByRole('link', { name: new RegExp(space) }).filter({ hasText: 'Tự tạo' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Chào cả nhóm, mình vào rồi!');
    await shot(b.page, 'd3-spaces');
  });

  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
