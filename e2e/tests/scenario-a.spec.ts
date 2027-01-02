import { expect, test } from '@playwright/test';
import {
  acceptRequest,
  choosePostType,
  message,
  messageBox,
  openComposer,
  openSpaceFromSidebar,
  registerStudent,
  requestToJoin,
  runId,
  sendAndReceive,
} from './helpers';

/**
 * PRD mục 43 — Scenario A (Project):
 * A đăng ký → hồ sơ React → đăng Find Teammate → B tìm "React" → thấy project → xin vào
 * → A chấp nhận → Space được tạo → A và B chat realtime.
 */
test('AC-F02-07, AC-F07-19, AC-F09-18: Kịch bản A — tìm teammate qua tìm kiếm, vào Space và chat realtime', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const project = `Expense Tracker ${id}`;

  const a = await test.step('A đăng ký và làm onboarding', () => registerStudent(browser, 'A', id, errors));

  await test.step('A thêm kỹ năng React vào hồ sơ', async () => {
    await a.page.goto('/profile/edit');
    await a.page.getByPlaceholder('vd: React, Figma, PostgreSQL').fill('React');
    await a.page.getByRole('button', { name: 'Thêm' }).first().click();
    await expect(a.page.getByRole('list', { name: 'Kỹ năng đã thêm' })).toContainText('React');
    const save = a.page.getByRole('button', { name: 'Lưu', exact: true }).first();
    const saved = a.page.waitForResponse((r) => r.url().endsWith('/profiles/me') && r.request().method() === 'PATCH');
    await save.click();
    expect((await saved).status()).toBe(200);
  });

  let postId = '';
  await test.step('A đăng bài Find Teammate', async () => {
    const dialog = await openComposer(a.page);
    await choosePostType(dialog, 'Tìm đồng đội / Project');
    await dialog.getByLabel('Nội dung bài viết').fill(`Tìm teammate làm ${project}, cần 1 bạn Frontend React`);
    await dialog.getByLabel(/Tên project/).fill(project);
    await dialog.getByLabel('Thêm công nghệ').fill('React');
    await dialog.getByLabel('Thêm công nghệ').press('Enter');
    await dialog.getByLabel('Vai trò 1', { exact: true }).fill('Frontend');
    const created = a.page.waitForResponse((r) => r.url().endsWith('/posts') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Đăng', exact: true }).click();
    const res = await created;
    expect(res.status()).toBe(201);
    postId = (await res.json()).id;
    await expect(a.page.locator('article', { hasText: project }).first()).toBeVisible();
  });

  const b = await test.step('B đăng ký và làm onboarding', () => registerStudent(browser, 'B', id, errors));

  await test.step('B tìm "React" và thấy project, thấy cả A ở tab Người', async () => {
    await b.page.goto('/search');
    await b.page.getByRole('searchbox', { name: 'Tìm kiếm', exact: true }).fill('React');
    await b.page.getByRole('searchbox', { name: 'Tìm kiếm', exact: true }).press('Enter');
    await expect(b.page.locator('article', { hasText: project }).first()).toBeVisible();

    await b.page.getByRole('tab', { name: /Người/ }).click();
    await expect(b.page.locator('article', { hasText: a.name })).toBeVisible();
    await expect(b.page.locator('article', { hasText: a.name })).toContainText('React');
    await b.page.getByRole('tab', { name: /Bài viết/ }).click();
  });

  await test.step('B gửi yêu cầu tham gia từ kết quả tìm kiếm', async () => {
    await requestToJoin(b.page.locator('article', { hasText: project }).first(), 'Mình làm React được 1 năm');
  });

  await test.step('A nhận thông báo realtime trên chuông (F11), không cần tải lại trang', async () => {
    const bell = a.page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    await expect(bell).toBeVisible();
    await bell.click();
    await expect(a.page.getByRole('region', { name: 'Danh sách thông báo' })).toContainText(`${b.name} muốn tham gia`);
    await a.page.keyboard.press('Escape');
  });

  await test.step('A chấp nhận → Space được tạo', () => acceptRequest(a.page, postId, b.name));

  await test.step('B nhận thông báo đã được nhận vào nhóm', async () => {
    await expect(b.page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' })).toBeVisible();
  });

  await test.step('Cả hai thấy nhóm ở thanh bên và vào cùng một Space', async () => {
    const spaceA = await openSpaceFromSidebar(a.page, project);
    const spaceB = await openSpaceFromSidebar(b.page, project);
    expect(spaceB).toBe(spaceA);
  });

  await test.step('A và B chat realtime hai chiều', async () => {
    await sendAndReceive(a.page, b.page, `Chào bạn, mình là chủ nhóm ${id}`);
    await sendAndReceive(b.page, a.page, `Chào anh, em vào rồi ${id}`);
  });

  await test.step('AC-F13-07: B thấy A đang gõ, A xóa hết chữ thì dòng đó biến mất', async () => {
    const typing = b.page.getByText(`${a.name} đang gõ…`);
    await messageBox(a.page).pressSequentially('Mình đang');
    await expect(typing).toBeVisible();
    await expect(a.page.getByText('đang gõ…')).toHaveCount(0);
    await messageBox(a.page).fill('');
    // Nhanh hơn 6 giây tự ẩn: chứng tỏ nhờ typing:stop
    await expect(typing).toHaveCount(0, { timeout: 3_000 });
  });

  await test.step('AC-F13-07: A gửi tin thì thấy B đã xem, không cần tải lại', async () => {
    await sendAndReceive(a.page, b.page, `B xem tin này nhé ${id}`);
    await expect(a.page.getByRole('group', { name: `Đã xem: ${b.name}` })).toBeVisible();
  });

  await test.step('Tải lại trang vẫn còn tin nhắn', async () => {
    await b.page.reload();
    await expect(message(b.page, `chủ nhóm ${id}`)).toBeVisible();
    await expect(message(b.page, `em vào rồi ${id}`)).toBeVisible();
  });

  expect(errors, 'không có lỗi JS hay lỗi 5xx').toEqual([]);
  await a.close();
  await b.close();
});
