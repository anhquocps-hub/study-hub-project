import { expect, test, type Page } from '@playwright/test';
import { message, messageBox, registerStudent, runId, sendAndReceive } from './helpers';

const API = process.env.API_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Gọi API bằng phiên đăng nhập của trang: chuẩn bị dữ liệu không thuộc kịch bản (kết bạn, vào nhóm). */
async function call(page: Page, method: 'GET' | 'POST', path: string, data?: object) {
  const res = await page.request.fetch(`${API}${path}`, { method, data });
  expect(res.ok(), `${method} ${path} → ${res.status()}`).toBeTruthy();
  return res.json().catch(() => null);
}

const typingLine = (page: Page) => page.getByTestId('typing-indicator');

/**
 * Kịch bản I — đang gõ và đã xem (F13, AC-F13-07), hai cửa sổ:
 * Space: A gõ → B thấy "đang gõ", xóa chữ thì mất → A gửi → A thấy ảnh của B dưới tin.
 * Tin nhắn riêng: A gửi, B chưa mở → chưa có "Đã xem" → B mở → A thấy "Đã xem" mà không tải lại.
 */
test('Kịch bản I — đang gõ và đã xem giữa hai cửa sổ', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A và B đăng ký', () => registerStudent(browser, 'IA', id, errors));
  const b = await registerStudent(browser, 'IB', id, errors);

  await test.step('Cả hai mở cùng một Space', async () => {
    const space = await call(a.page, 'POST', '/spaces', { name: `Nhóm F13 ${id}` });
    const link = await call(a.page, 'POST', `/spaces/${space.id}/invite-links`, {});
    await call(b.page, 'POST', `/invites/${link.code}/join`);
    for (const { page } of [a, b]) {
      await page.goto(`/spaces/${space.id}`);
      await expect(messageBox(page)).toBeVisible();
    }
  });

  await test.step('AC-F13-01, 02: A gõ thì B thấy, A không thấy chính mình; xóa chữ thì mất', async () => {
    // Gõ hơn 3 giây: B có thể vào kênh sau lần báo đầu tiên của A, lần báo sau thì chắc chắn nhận được
    await messageBox(a.page).pressSequentially('Chào cả nhóm, tối nay mình họp nhé mọi người', { delay: 90 });
    await expect(typingLine(b.page)).toHaveText(`${a.name} đang gõ…`);
    await expect(typingLine(a.page)).toBeEmpty();
    await shot(b.page, 'i1-typing');
    await messageBox(a.page).fill('');
    await expect(typingLine(b.page)).toBeEmpty({ timeout: 2_000 });
  });

  await test.step('AC-F13-05: A gửi tin, B đang mở kênh → A thấy ảnh của B dưới tin', async () => {
    await sendAndReceive(a.page, b.page, 'Tối nay họp nhé');
    await expect(typingLine(b.page)).toBeEmpty();
    await expect(a.page.getByRole('group', { name: `Đã xem: ${b.name}` })).toBeVisible();
    await shot(a.page, 'i2-space-read');
  });

  await test.step('AC-F13-02: A đóng trang khi đang gõ thì dòng "đang gõ" mất', async () => {
    await messageBox(a.page).pressSequentially('Mình');
    await expect(typingLine(b.page)).toHaveText(`${a.name} đang gõ…`);
    await a.page.goto('/');
    await expect(typingLine(b.page)).toBeEmpty({ timeout: 6_000 });
  });

  await test.step('AC-F13-04: tin nhắn riêng — B mở cuộc trò chuyện thì A thấy "Đã xem"', async () => {
    const meA = await call(a.page, 'GET', '/auth/me');
    const meB = await call(b.page, 'GET', '/auth/me');
    await call(a.page, 'POST', `/users/${meB.id}/friend-request`);
    await call(b.page, 'POST', `/users/${meA.id}/friend-request`);
    const { id: conversationId } = await call(a.page, 'POST', `/users/${meB.id}/conversation`);

    await a.page.goto(`/messages/${conversationId}`);
    const box = a.page.getByLabel(`Tin nhắn gửi ${b.name}`);
    await box.fill('Bạn rảnh không?');
    await box.press('Enter');
    await expect(message(a.page, 'Bạn rảnh không?')).toBeVisible();
    const seen = a.page.getByText('Đã xem', { exact: true });
    await a.page.waitForTimeout(1_500);
    await expect(seen).toBeHidden();

    await b.page.goto(`/messages/${conversationId}`);
    await expect(message(b.page, 'Bạn rảnh không?')).toBeVisible();
    await expect(seen).toBeVisible();
    await shot(a.page, 'i3-direct-seen');

    await b.page.getByLabel(`Tin nhắn gửi ${a.name}`).pressSequentially('Có');
    await expect(typingLine(a.page)).toHaveText(`${b.name} đang gõ…`);
    await shot(a.page, 'i4-direct-typing');
  });

  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
