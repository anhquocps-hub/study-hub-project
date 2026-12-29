import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';

/** Mỗi lần chạy một mã riêng: tên, email, project, mã lớp không trùng giữa các lần chạy. */
export const runId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

export interface Student {
  page: Page;
  name: string;
  email: string;
  close: () => Promise<void>;
}

/** Lỗi JS trên trang hoặc API 5xx là lỗi thật, làm test fail ngay thay vì chờ timeout. */
function watch(page: Page, label: string, errors: string[]) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 500) errors.push(`${label} HTTP ${r.status()} ${r.request().method()} ${r.url()}`);
  });
}

const BE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../BE');
const SIGNUP_CODE = '246810';

/** Mã đăng ký thật chỉ nằm trong email: đặt mã đã biết cho lần gửi gần nhất (BE/src/db/e2e-signup-code.ts). */
function setKnownCode(email: string) {
  execFileSync('npx', ['tsx', 'src/db/e2e-signup-code.ts', email, SIGNUP_CODE], { cwd: BE_DIR, stdio: 'inherit', shell: true });
}

/** Đăng ký tài khoản mới bằng email HCMUTE qua giao diện, nhập mã, rồi làm onboarding (ngành Kỹ thuật phần mềm). */
export async function registerStudent(browser: Browser, label: string, id: string, errors: string[]): Promise<Student> {
  const context = await browser.newContext();
  const page = await context.newPage();
  watch(page, label, errors);
  const name = `SV ${label} ${id}`;
  const email = `e2e-${label.toLowerCase()}-${id}@student.hcmute.edu.vn`;

  await page.goto('/register');
  await page.locator('input[name=fullName]').fill(name);
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill('Demo@12345');
  await page.locator('input[name=confirmPassword]').fill('Demo@12345');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();

  await expect(page.getByRole('heading', { name: 'Nhập mã xác minh' })).toBeVisible();
  setKnownCode(email);
  await page.getByLabel('Chữ số thứ 1').click();
  await page.keyboard.type(SIGNUP_CODE);
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();

  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel('Ngành học').selectOption('hcmute_se');
  await page.getByRole('button', { name: /Hoàn tất/ }).click();
  await expect(page).toHaveURL(/\/$/);
  return { page, name, email, close: () => context.close() };
}

/** Mở hộp đăng bài từ bảng tin. */
export async function openComposer(page: Page): Promise<Locator> {
  await page.goto('/');
  await page.getByRole('region', { name: 'Tạo bài viết nhanh' }).getByRole('button').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chọn loại bài trong hộp soạn bài: mở viên "Loại bài viết", bấm mục có tên đó (danh sách nằm ngoài dialog). */
export async function choosePostType(dialog: Locator, label: string) {
  await dialog.getByRole('button', { name: /^Loại bài viết:/ }).click();
  await dialog.page().getByRole('menuitemradio', { name: label, exact: true }).click();
  await expect(dialog.getByRole('button', { name: `Loại bài viết: ${label}` })).toBeVisible();
}

/** Người gửi xin vào nhóm từ thẻ bài tuyển (trên trang tìm kiếm hoặc trang bài). */
export async function requestToJoin(card: Locator, message = '') {
  await card.getByRole('button', { name: 'Xin tham gia' }).click();
  const dialog = card.page().getByRole('dialog');
  if (message) await dialog.getByRole('textbox').fill(message);
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(card.getByText('Đang chờ duyệt')).toBeVisible();
}

/** Chủ bài mở bài, chấp nhận yêu cầu của `requester`: Space được tạo. */
export async function acceptRequest(owner: Page, postId: string, requester: string) {
  await owner.goto(`/posts/${postId}`);
  await owner.locator('article').first().getByRole('button', { name: 'Yêu cầu tham gia (1)' }).click();
  const modal = owner.getByRole('dialog');
  await expect(modal.getByText(requester)).toBeVisible();
  await modal.getByRole('button', { name: /^Chấp nhận/ }).click();
  await expect(modal.getByRole('status')).toContainText(`Đã nhận ${requester}`);
  await expect(modal.getByRole('status')).toContainText('#general');
  await modal.getByRole('button', { name: 'Đóng' }).click();
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Vào Space bằng link ở thanh bên trái (kiểm tra luôn nhóm mới đã hiện ở đó). Trả về id Space. */
export async function openSpaceFromSidebar(page: Page, spaceName: string) {
  await page.goto('/');
  const link = page.getByRole('link', { name: new RegExp(escape(spaceName)) }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/spaces\//);
  await expect(messageBox(page)).toBeVisible();
  return new URL(page.url()).pathname.split('/spaces/')[1]!;
}

export const messageBox = (page: Page) => page.getByLabel(/Tin nhắn gửi vào/);
export const message = (page: Page, text: string) => page.locator('article', { hasText: text });

/** `from` gửi một tin, `to` phải nhận được trong vài giây mà không cần tải lại (realtime). */
export async function sendAndReceive(from: Page, to: Page, text: string) {
  await messageBox(from).fill(text);
  await messageBox(from).press('Enter');
  await expect(message(from, text)).toBeVisible();
  await expect(message(to, text)).toBeVisible({ timeout: 5_000 });
}

/** Năm học hiện tại, giống termOptions() của FE: năm học mới bắt đầu từ tháng 8. */
export function currentAcademicYear(now = new Date()) {
  const start = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${start + 1}`;
}
