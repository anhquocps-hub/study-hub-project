import { expect, test } from '@playwright/test';
import {
  acceptRequest,
  choosePostType,
  currentAcademicYear,
  message,
  openComposer,
  openSpaceFromSidebar,
  registerStudent,
  requestToJoin,
  runId,
  sendAndReceive,
} from './helpers';

/**
 * PRD mục 43 — Scenario B (Study):
 * A đăng Find Study Group (HCMUTE · Database · năm học · HK1 · Teacher A · DB01)
 * → B search đúng môn / lớp → thấy group → xin vào → A chấp nhận → Space → chat realtime.
 * Môn "Database" trong seed là "Cơ sở dữ liệu" (IT204); mã lớp thêm mã lần chạy để không trùng dữ liệu cũ.
 */
test('AC-F09-18: Kịch bản B — lọc nhóm học theo môn / lớp / giảng viên, vào Space và chat realtime', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const classCode = `DB01-${id}`.toUpperCase();
  const year = currentAcademicYear();

  const a = await test.step('A đăng ký và làm onboarding', () => registerStudent(browser, 'C', id, errors));
  const b = await test.step('B đăng ký và làm onboarding', () => registerStudent(browser, 'D', id, errors));

  await test.step('A đăng bài Find Study Group', async () => {
    const dialog = await openComposer(a.page);
    await choosePostType(dialog, 'Tìm nhóm học');
    await dialog.getByLabel('Nội dung bài viết').fill(`Tìm nhóm ôn thi Cơ sở dữ liệu lớp ${classCode}`);
    const subject = dialog.getByLabel(/^Môn học/);
    await expect(subject.locator('option', { hasText: 'Cơ sở dữ liệu' })).toHaveCount(1);
    const label = (await subject.locator('option', { hasText: 'Cơ sở dữ liệu' }).textContent())!;
    await subject.selectOption({ label });
    await dialog.getByLabel(/^Giảng viên/).fill('Teacher A');
    await dialog.getByLabel(/^Mã lớp/).fill(classCode);
    await dialog.getByLabel('Năm học').fill(year);
    await dialog.getByLabel('Học kỳ').selectOption('HK1');
    await dialog.getByLabel(/^Số bạn cần tìm/).fill('3');
    const created = a.page.waitForResponse((r) => r.url().endsWith('/posts') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Đăng', exact: true }).click();
    expect((await created).status()).toBe(201);
    await expect(a.page.locator('article', { hasText: classCode }).first()).toBeVisible();
  });

  let postId = '';
  await test.step('B lọc đúng trường, môn (không dấu), lớp, giảng viên, học kỳ → thấy đúng 1 nhóm', async () => {
    await b.page.goto('/search?tab=groups');
    await b.page.getByRole('button', { name: /Bộ lọc nâng cao/ }).click();
    const filters = b.page.getByRole('dialog');
    await filters.getByLabel('Trường Đại học').selectOption('hcmute');
    await filters.locator('#filter-subject').fill('co so du lieu');
    await filters.locator('#filter-classCode').fill(classCode.toLowerCase());
    await filters.locator('#filter-lecturer').fill('teacher a');
    await filters.getByRole('group', { name: /Học kỳ/ }).getByRole('button', { name: /^HK1/ }).click();
    await filters.getByRole('button', { name: /Áp dụng bộ lọc/ }).click();

    const results = b.page.getByRole('tabpanel').locator('article');
    await expect(results).toHaveCount(1);
    const group = results.first();
    await expect(group).toContainText(`Cơ sở dữ liệu · ${classCode}`);
    await expect(group).toContainText('Đang tuyển');
    await expect(group).toContainText('1/4 thành viên');

    await group.getByRole('link', { name: 'Xem và xin vào' }).click();
    await expect(b.page).toHaveURL(/\/posts\//);
    postId = new URL(b.page.url()).pathname.split('/posts/')[1]!;
  });

  await test.step('B gửi yêu cầu tham gia từ trang bài tuyển', async () => {
    await requestToJoin(b.page.locator('article').first());
  });

  await test.step('A chấp nhận → Space được tạo', () => acceptRequest(a.page, postId, b.name));

  await test.step('Cả hai vào cùng một Space từ thanh bên', async () => {
    const spaceA = await openSpaceFromSidebar(a.page, classCode);
    const spaceB = await openSpaceFromSidebar(b.page, classCode);
    expect(spaceB).toBe(spaceA);
  });

  await test.step('A và B chat realtime hai chiều; tải lại vẫn còn', async () => {
    await sendAndReceive(a.page, b.page, `Tối nay ôn chương 3 nhé ${id}`);
    await sendAndReceive(b.page, a.page, `Ok, mình chuẩn bị đề cương ${id}`);
    await a.page.reload();
    await expect(message(a.page, `ôn chương 3 nhé ${id}`)).toBeVisible();
  });

  await test.step('Thẻ nhóm của B giờ dẫn thẳng vào Space', async () => {
    await b.page.goto(`/search?tab=groups&classCode=${encodeURIComponent(classCode)}`);
    const group = b.page.getByRole('tabpanel').locator('article').first();
    await expect(group).toContainText('2/4 thành viên');
    await expect(group.getByRole('link', { name: /Vào nhóm/ })).toBeVisible();
  });

  expect(errors, 'không có lỗi JS hay lỗi 5xx').toEqual([]);
  await a.close();
  await b.close();
});
