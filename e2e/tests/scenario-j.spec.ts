import { expect, test, type Page } from '@playwright/test';
import { choosePostType, messageBox, openComposer, registerStudent, runId } from './helpers';

async function addSkills(page: Page, skills: string[]) {
  await page.goto('/profile/edit');
  for (const skill of skills) {
    await page.getByPlaceholder('vd: React, Figma, PostgreSQL').fill(skill);
    await page.getByRole('button', { name: 'Thêm' }).first().click();
    await expect(page.getByRole('list', { name: 'Kỹ năng đã thêm' })).toContainText(skill);
  }
  const saved = page.waitForResponse((r) => r.url().endsWith('/profiles/me') && r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Lưu', exact: true }).first().click();
  expect((await saved).status()).toBe(200);
}

/**
 * F16 (AC-F16-12): B chưa có kỹ năng thì được mời bổ sung hồ sơ → thêm kỹ năng → Bảng tin gợi ý bài của A kèm lý do
 * → A thấy B trong "Đồng đội phù hợp", mời → B chấp nhận và vào Space.
 */
test('Kịch bản J — gợi ý nhóm và đồng đội phù hợp, mời từ gợi ý', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const project = `Goi y ${id}`;
  // Kỹ năng riêng của lần chạy này để hai người luôn đứng đầu gợi ý của nhau
  const skill = `Skill${id}`;

  const a = await registerStudent(browser, 'A', id, errors);
  const b = await registerStudent(browser, 'B', id, errors);
  const forB = b.page.getByRole('region', { name: 'Gợi ý cho bạn' });

  await test.step('B chưa có kỹ năng và môn học: Bảng tin mời bổ sung hồ sơ', async () => {
    await expect(forB.getByText(/Thêm kỹ năng và môn đang học/)).toBeVisible();
    await forB.getByRole('link', { name: 'Thêm kỹ năng' }).click();
    await expect(b.page).toHaveURL(/\/profile\/edit/);
    await addSkills(b.page, ['React', skill]);
  });

  let postId = '';
  await test.step('A đăng bài cần React và một kỹ năng nữa', async () => {
    const dialog = await openComposer(a.page);
    await choosePostType(dialog, 'Tìm đồng đội / Project');
    await dialog.getByLabel('Nội dung bài viết').fill(`Tìm teammate làm ${project}`);
    await dialog.getByLabel(/Tên project/).fill(project);
    for (const tech of ['React', skill]) {
      await dialog.getByLabel('Thêm công nghệ').fill(tech);
      await dialog.getByLabel('Thêm công nghệ').press('Enter');
    }
    await dialog.getByLabel('Vai trò 1', { exact: true }).fill('Frontend');
    const created = a.page.waitForResponse((r) => r.url().endsWith('/posts') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Đăng', exact: true }).click();
    const res = await created;
    expect(res.status()).toBe(201);
    postId = (await res.json()).id;
  });

  await test.step('B thấy bài của A trong gợi ý, kèm lý do', async () => {
    await b.page.goto('/');
    const card = forB.getByRole('listitem').filter({ has: b.page.getByRole('heading', { name: project }) });
    await expect(card).toContainText('Rất phù hợp');
    await expect(card).toContainText(`Khớp 2/2 kỹ năng: React, ${skill}`);
    await expect(card).toContainText('Cùng trường HCMUTE');
    await card.getByRole('link', { name: project }).click();
    await expect(b.page).toHaveURL(new RegExp(`/posts/${postId}`));
    await expect(b.page.getByRole('heading', { name: 'Chi tiết bài viết' })).toBeAttached(); // đã rời Bảng tin
    await expect(b.page.getByRole('button', { name: 'Xin tham gia' })).toBeVisible();
    await expect(b.page.getByRole('region', { name: 'Đồng đội phù hợp' })).toHaveCount(0);
  });

  await test.step('A đi từ bài trên Bảng tin tới "Đồng đội phù hợp" và mời B', async () => {
    await a.page.goto('/');
    await a.page.locator('article', { hasText: project }).first().getByRole('link', { name: 'Xem đồng đội phù hợp' }).click();
    const section = a.page.getByRole('region', { name: 'Đồng đội phù hợp' });
    const card = section.getByRole('listitem').filter({ has: a.page.getByRole('heading', { name: b.name }) });
    await expect(card).toContainText(`Khớp 2/2 kỹ năng: React, ${skill}`);
    await expect(section).toBeInViewport();
    await card.getByRole('button', { name: `Mời ${b.name}` }).click();
    const dialog = a.page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Nhóm mình cần bạn!');
    await dialog.getByRole('button', { name: 'Gửi lời mời' }).click();
    await dialog.getByRole('button', { name: 'Xong' }).click();
    await expect(card.getByRole('button', { name: `Đã mời ${b.name}` })).toBeVisible();
    await a.page.reload();
    await expect(section.getByRole('status', { name: 'Đang tải gợi ý' })).toHaveCount(0);
    await expect(section.getByRole('heading', { name: b.name })).toHaveCount(0);
  });

  await test.step('B chấp nhận lời mời và vào Space', async () => {
    await b.page.goto(`/posts/${postId}`);
    await b.page.getByRole('button', { name: 'Chấp nhận lời mời' }).click();
    await expect(b.page).toHaveURL(/\/spaces\//);
    await expect(messageBox(b.page)).toBeVisible();
  });

  await a.close();
  await b.close();
  expect(errors).toEqual([]);
});
