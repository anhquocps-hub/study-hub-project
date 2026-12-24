import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const API = process.env.API_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR;

/** Chụp ảnh để soát giao diện khi chạy tay (SHOTS_DIR=...); CI không đặt biến này nên bỏ qua. */
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function userIdOf(page: Page) {
  const res = await page.request.get(`${API}/auth/me`);
  expect(res.ok()).toBe(true);
  return ((await res.json()) as { id: string }).id;
}

/**
 * Kịch bản C — kết bạn và nhắn tin riêng, tạo cộng đồng và kênh:
 * A gửi lời mời kết bạn → B chấp nhận ở "Lời mời & yêu cầu" → A nhắn tin riêng → B thấy tin chưa đọc và trả lời realtime
 * → A tạo cộng đồng sở thích rồi thêm kênh chat.
 */
test('Kịch bản C — kết bạn, nhắn tin riêng, tạo cộng đồng và kênh', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'A', id, errors));
  const b = await registerStudent(browser, 'B', id, errors);
  const bId = await userIdOf(b.page);
  const aId = await userIdOf(a.page);

  await test.step('A gửi lời mời kết bạn từ hồ sơ của B', async () => {
    await a.page.goto(`/users/${bId}`);
    await a.page.getByRole('button', { name: 'Kết bạn' }).click();
    await expect(a.page.getByText('Đã gửi lời mời kết bạn', { exact: true })).toBeVisible();
    await shot(a.page, 'c1-profile-outgoing');
  });

  await test.step('B chấp nhận ở tab Kết bạn', async () => {
    await b.page.goto('/me/requests?tab=friends');
    const incoming = b.page.getByRole('region', { name: /Lời mời nhận được/ });
    await expect(incoming.getByRole('link', { name: a.name })).toBeVisible();
    await shot(b.page, 'c2-requests');
    await b.page.getByRole('button', { name: `Chấp nhận kết bạn với ${a.name}` }).click();
    await expect(b.page.getByText('Chưa có lời mời kết bạn nào.')).toBeVisible();
  });

  await test.step('A mở "Nhắn tin" và gửi tin', async () => {
    await a.page.goto(`/users/${bId}`);
    await a.page.getByRole('button', { name: 'Nhắn tin' }).click();
    await expect(a.page).toHaveURL(/\/messages\/.+/);
    const box = a.page.getByLabel(`Tin nhắn gửi ${b.name}`);
    await box.fill('Chào bạn, mình làm chung đồ án nhé!');
    await box.press('Enter');
    await expect(a.page.locator('article', { hasText: 'Chào bạn, mình làm chung đồ án nhé!' })).toBeVisible();
  });

  await test.step('B thấy tin chưa đọc ở thanh trái, mở ra và trả lời realtime', async () => {
    await b.page.goto('/');
    await expect(b.page.getByLabel('1 cuộc trò chuyện chưa đọc')).toBeVisible();
    await b.page.getByRole('link', { name: /^Tin nhắn/ }).click();
    await b.page.getByRole('link', { name: new RegExp(a.name) }).click();
    await expect(b.page.locator('article', { hasText: 'Chào bạn, mình làm chung đồ án nhé!' })).toBeVisible();
    const box = b.page.getByLabel(`Tin nhắn gửi ${a.name}`);
    await box.fill('Ok bạn!');
    await box.press('Enter');
    await expect(a.page.locator('article', { hasText: 'Ok bạn!' })).toBeVisible();
    // Cả hai đang mở cuộc trò chuyện: không ai còn bị báo chưa đọc
    await expect(b.page.getByLabel('1 cuộc trò chuyện chưa đọc')).toHaveCount(0);
    await expect(a.page.getByLabel('1 cuộc trò chuyện chưa đọc')).toHaveCount(0);
    await shot(b.page, 'c3-messages');
  });

  const community = `Nhóm cầu lông ${id}`;
  await test.step('A tạo cộng đồng sở thích từ thanh trái', async () => {
    await a.page.getByRole('button', { name: 'Tạo cộng đồng' }).first().click();
    const dialog = a.page.getByRole('dialog', { name: 'Tạo cộng đồng' });
    await dialog.getByLabel('Tên cộng đồng').fill(community);
    await dialog.getByLabel('Mô tả').fill('Rủ nhau đánh cầu lông cuối tuần.');
    await shot(a.page, 'c4-create-community');
    await dialog.getByRole('button', { name: 'Tạo cộng đồng' }).click();
    await expect(a.page).toHaveURL(/\/communities\/.+/);
    await expect(a.page.getByRole('heading', { name: community })).toBeVisible();
  });

  await test.step('A (chủ cộng đồng) thêm kênh chat', async () => {
    await a.page.getByRole('button', { name: 'Tạo kênh mới' }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Tạo kênh mới' });
    await dialog.getByLabel('Tên kênh').fill('Lich Thi Dau');
    await expect(dialog.getByLabel('Tên kênh')).toHaveValue('lich-thi-dau');
    await dialog.getByRole('button', { name: 'Tạo kênh' }).click();
    await expect(a.page.getByRole('heading', { level: 1, name: '# lich-thi-dau' })).toBeVisible();
    await shot(a.page, 'c5-new-channel');
  });

  expect(aId).not.toBe(bId);
  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
