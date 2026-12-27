import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const SHOTS = process.env.SHOTS_DIR;

/** Chụp ảnh để soát giao diện khi chạy tay (SHOTS_DIR=...); CI không đặt biến này nên bỏ qua. */
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/**
 * Kịch bản G — quản lý thành viên cộng đồng riêng tư (thêm: chặn rồi bỏ chặn, chuyển quyền chủ rồi rời ở cuối):
 * A tạo cộng đồng riêng tư → B gửi yêu cầu → A nhận thông báo, mở tab Thành viên và duyệt → B được báo và vào được
 * → A đặt B làm điều hành viên, rồi mời B ra → B quay về màn khóa.
 */
test('Kịch bản G — duyệt, phân quyền và mời ra khỏi cộng đồng riêng tư', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'A', id, errors));
  const b = await registerStudent(browser, 'B', id, errors);
  const community = `Nhóm đồ án kín ${id}`;

  let communityPath = '';
  await test.step('A tạo cộng đồng riêng tư', async () => {
    await a.page.getByRole('button', { name: 'Tạo cộng đồng' }).first().click();
    const dialog = a.page.getByRole('dialog', { name: 'Tạo cộng đồng' });
    await dialog.getByLabel('Tên cộng đồng').fill(community);
    await dialog.getByLabel('Ai được xem và tham gia').selectOption('PRIVATE');
    await dialog.getByRole('button', { name: 'Tạo cộng đồng' }).click();
    await expect(a.page).toHaveURL(/\/communities\/[0-9a-f-]{36}/);
    communityPath = new URL(a.page.url()).pathname;
    await expect(a.page.getByRole('button', { name: 'Cài đặt cộng đồng' })).toBeVisible();
  });

  await test.step('B gửi yêu cầu tham gia', async () => {
    await b.page.goto(communityPath);
    await b.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first().click();
    await expect(b.page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' }).first()).toBeVisible();
  });

  await test.step('A nhận thông báo realtime, bấm vào thì mở tab Thành viên và duyệt B', async () => {
    const bell = a.page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    await expect(bell).toBeVisible();
    await bell.click();
    const list = a.page.getByRole('region', { name: 'Danh sách thông báo' });
    await expect(list).toContainText(`${b.name} xin tham gia cộng đồng ${community}`);
    await list.getByText(community).click();
    await expect(a.page).toHaveURL(new RegExp(`${communityPath}\\?tab=members`));

    const pending = a.page.getByRole('region', { name: /Yêu cầu tham gia/ });
    await expect(pending.getByRole('link', { name: b.name })).toBeVisible();
    await shot(a.page, 'g1-pending');
    await pending.getByRole('button', { name: `Duyệt ${b.name}` }).click();
    await expect(pending.getByText(/Chưa có ai xin tham gia/)).toBeVisible();
    await expect(a.page.getByRole('region', { name: /^Thành viên/ }).getByRole('link', { name: b.name })).toBeVisible();
  });

  await test.step('B được báo đã duyệt và vào được cộng đồng', async () => {
    await expect(b.page.getByRole('button', { name: 'Thông báo (1 chưa đọc)' })).toBeVisible();
    await b.page.reload();
    await expect(b.page.getByRole('tab', { name: /Thành viên/ })).toBeVisible();
    await expect(b.page.getByRole('button', { name: 'Cài đặt cộng đồng' })).toHaveCount(0);
  });

  await test.step('A đặt B làm điều hành viên, rồi mời B ra (có hỏi lại)', async () => {
    const members = a.page.getByRole('region', { name: /^Thành viên/ });
    await members.getByRole('button', { name: `Tùy chọn cho ${b.name}` }).click();
    await a.page.getByRole('menuitem', { name: 'Đặt làm điều hành viên' }).click();
    const row = members.getByRole('listitem').filter({ hasText: b.name });
    await expect(row.getByText('Điều hành viên')).toBeVisible();
    await shot(a.page, 'g2-moderator');

    await members.getByRole('button', { name: `Tùy chọn cho ${b.name}` }).click();
    await a.page.getByRole('menuitem', { name: 'Mời ra khỏi cộng đồng' }).click();
    const confirm = a.page.getByRole('alertdialog', { name: `Mời ${b.name} ra khỏi cộng đồng?` });
    await confirm.getByRole('button', { name: 'Mời ra' }).click();
    await expect(row).toHaveCount(0);
  });

  await test.step('B bị mời ra: quay về màn khóa của cộng đồng riêng tư', async () => {
    await b.page.reload();
    await expect(b.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first()).toBeVisible();
    await expect(b.page.getByRole('tab', { name: /Thành viên/ })).toHaveCount(0);
  });

  await test.step('B xin vào lại, A chặn B từ yêu cầu đang chờ (BR-F03-16)', async () => {
    await b.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first().click();
    await expect(b.page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' }).first()).toBeVisible();

    await a.page.reload();
    const pending = a.page.getByRole('region', { name: /Yêu cầu tham gia/ });
    await pending.getByRole('button', { name: `Tùy chọn cho yêu cầu của ${b.name}` }).click();
    await a.page.getByRole('menuitem', { name: 'Chặn khỏi cộng đồng' }).click();
    const confirm = a.page.getByRole('alertdialog', { name: `Chặn ${b.name} khỏi cộng đồng?` });
    await confirm.getByRole('button', { name: 'Chặn' }).click();
    const banned = a.page.getByRole('region', { name: /^Đã chặn/ });
    await expect(banned.getByRole('link', { name: b.name })).toBeVisible();
    await expect(pending.getByText(/Chưa có ai xin tham gia/)).toBeVisible();
    await shot(a.page, 'g3-banned');
  });

  await test.step('B bị chặn: màn khóa nêu lý do, không xin vào được; A bỏ chặn thì B xin lại được', async () => {
    await b.page.reload();
    await expect(b.page.getByText(/Chủ cộng đồng đã chặn bạn/)).toBeVisible();
    await expect(b.page.getByRole('button', { name: /Bạn đã bị chặn/ }).first()).toBeDisabled();
    await shot(b.page, 'g4-banned-gate');

    const banned = a.page.getByRole('region', { name: /^Đã chặn/ });
    await banned.getByRole('button', { name: `Bỏ chặn ${b.name}` }).click();
    await expect(banned.getByText(/Bạn chưa chặn ai/)).toBeVisible();
    await b.page.reload();
    await expect(b.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first()).toBeEnabled();
  });

  await test.step('F15: B vào lại, A chuyển quyền chủ; B đang mở trang thấy nút của chủ mà không tải lại', async () => {
    await b.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first().click();
    await expect(b.page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' }).first()).toBeVisible();
    await a.page.reload();
    await a.page.getByRole('button', { name: `Duyệt ${b.name}` }).click();
    const members = a.page.getByRole('region', { name: /^Thành viên/ });
    await expect(members.getByRole('link', { name: b.name })).toBeVisible();
    await b.page.goto(`${communityPath}?tab=members`);
    const seenByB = b.page.getByRole('region', { name: /^Thành viên/ });
    await expect(seenByB.getByRole('listitem').filter({ hasText: a.name }).getByText('Chủ cộng đồng')).toBeVisible();
    await expect(b.page.getByRole('button', { name: 'Cài đặt cộng đồng' })).toHaveCount(0);
    // Đánh dấu cửa sổ: tải lại trang thì dấu này mất.
    await b.page.evaluate(() => Object.assign(window, { stillHere: true }));

    await members.getByRole('button', { name: `Tùy chọn cho ${b.name}` }).click();
    await a.page.getByRole('menuitem', { name: 'Chuyển quyền chủ' }).click();
    const confirm = a.page.getByRole('alertdialog', { name: `Chuyển quyền chủ ${community} cho ${b.name}?` });
    await expect(confirm).toContainText('Bạn sẽ thành Điều hành viên');
    await shot(a.page, 'g5-transfer-confirm');
    await confirm.getByRole('button', { name: 'Chuyển quyền' }).click();
    await expect(members.getByRole('listitem').filter({ hasText: b.name }).getByText('Chủ cộng đồng')).toBeVisible();
    await expect(members.getByRole('listitem').filter({ hasText: a.name }).getByText('Điều hành viên')).toBeVisible();
    await expect(a.page.getByRole('button', { name: 'Cài đặt cộng đồng' })).toHaveCount(0);
    await shot(a.page, 'g6-transferred');

    await expect(b.page.getByRole('button', { name: 'Cài đặt cộng đồng' })).toBeVisible();
    await expect(seenByB.getByRole('listitem').filter({ hasText: b.name }).getByText('Chủ cộng đồng')).toBeVisible();
    expect(await b.page.evaluate(() => 'stillHere' in window)).toBe(true);
    await b.page.getByRole('button', { name: /^Thông báo \(/ }).click();
    await expect(b.page.getByRole('region', { name: 'Danh sách thông báo' })).toContainText(
      `${a.name} đã chuyển quyền chủ ${community} cho bạn`,
    );
    await shot(b.page, 'g7-new-owner');
  });

  await test.step('F15: A không còn là chủ nên rời được cộng đồng', async () => {
    await a.page.goto(`${communityPath}?tab=chat`);
    a.page.once('dialog', (dialog) => void dialog.accept());
    await a.page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await a.page.getByRole('button', { name: 'Rời cộng đồng' }).click();
    await expect(a.page.getByRole('button', { name: 'Gửi yêu cầu tham gia' }).first()).toBeVisible();
  });

  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
