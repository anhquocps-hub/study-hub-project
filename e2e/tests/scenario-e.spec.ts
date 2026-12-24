import { expect, test, type Page } from '@playwright/test';
import { choosePostType, registerStudent, runId } from './helpers';

const SHOTS = process.env.SHOTS_DIR;

/** Chụp ảnh để soát giao diện khi chạy tay (SHOTS_DIR=...); CI không đặt biến này nên bỏ qua. */
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/**
 * Kịch bản E — bài viết trong cộng đồng chỉ thành viên xem được:
 * A tạo cộng đồng, đăng bài ở tab "Bài viết" → B (chưa tham gia) chỉ thấy số bài, mở link bài thì gặp màn khóa
 * → B tham gia → thấy bài ngay và bình luận được.
 */
test('Kịch bản E — bài viết trong cộng đồng chỉ thành viên xem', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'A', id, errors));
  const b = await registerStudent(browser, 'B', id, errors);
  const community = `CLB Guitar ${id}`;
  const content = `Lịch tập tuần này của ${community}: tối thứ 5`;

  let communityPath = '';
  await test.step('A tạo cộng đồng sở thích', async () => {
    await a.page.getByRole('button', { name: 'Tạo cộng đồng' }).first().click();
    const dialog = a.page.getByRole('dialog', { name: 'Tạo cộng đồng' });
    await dialog.getByLabel('Tên cộng đồng').fill(community);
    await dialog.getByRole('button', { name: 'Tạo cộng đồng' }).click();
    await expect(a.page).toHaveURL(/\/communities\/[0-9a-f-]{36}/);
    communityPath = new URL(a.page.url()).pathname;
  });

  let postPath = '';
  await test.step('A đăng bài ở tab Bài viết, cộng đồng được chọn sẵn', async () => {
    await a.page.getByRole('tab', { name: /Bài viết/ }).click();
    await expect(a.page.getByRole('heading', { name: 'Chưa có bài viết nào' })).toBeVisible();
    await a.page.getByRole('button', { name: `Đăng bài trong ${community}…` }).click();
    const dialog = a.page.getByRole('dialog');
    await expect(dialog.getByText(`Chỉ thành viên ${community} xem được bài này.`)).toBeVisible();
    await choosePostType(dialog, 'Bài viết thường');
    await dialog.getByLabel('Nội dung bài viết').fill(content);
    await dialog.getByRole('button', { name: 'Đăng', exact: true }).click();
    const article = a.page.getByRole('article').filter({ hasText: content });
    await expect(article).toBeVisible();
    await expect(article.getByRole('link', { name: new RegExp(`${community}.*chỉ thành viên`) })).toBeVisible();
    postPath = (await article.locator('a[href^="/posts/"]').first().getAttribute('href')) ?? '';
    expect(postPath).toMatch(/^\/posts\/[0-9a-f-]{36}$/);
    await shot(a.page, 'e1-community-posts');
  });

  await test.step('B chưa tham gia: không thấy bài trên bảng tin, mở link bài gặp màn khóa', async () => {
    await b.page.goto('/');
    await expect(b.page.getByRole('region', { name: 'Tạo bài viết nhanh' })).toBeVisible();
    await expect(b.page.getByText(content)).toHaveCount(0);
    await b.page.goto(postPath);
    await expect(b.page.getByRole('heading', { name: `Bài này chỉ dành cho thành viên ${community}` })).toBeVisible();
    await expect(b.page.getByText(content)).toHaveCount(0);
    await shot(b.page, 'e2-locked-post');
    await b.page.getByRole('link', { name: `Xem cộng đồng ${community}` }).click();
    await expect(b.page).toHaveURL(new RegExp(communityPath));
  });

  await test.step('B thấy số bài ở tab Bài viết, tham gia xong thấy bài và bình luận', async () => {
    await b.page.getByRole('tab', { name: /Bài viết/ }).click();
    await expect(b.page.getByRole('heading', { name: 'Có 1 bài viết trong cộng đồng' })).toBeVisible();
    await shot(b.page, 'e3-locked-tab');
    await b.page.getByRole('tabpanel').getByRole('button', { name: 'Tham gia' }).click();
    const article = b.page.getByRole('article').filter({ hasText: content });
    await expect(article).toBeVisible();

    await b.page.goto(postPath);
    const box = b.page.getByRole('textbox', { name: 'Viết bình luận' });
    await box.fill('Mình tham gia buổi tối thứ 5 nhé');
    await b.page.getByRole('button', { name: 'Gửi bình luận' }).click();
    await expect(b.page.getByText('Mình tham gia buổi tối thứ 5 nhé')).toBeVisible();
  });

  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
