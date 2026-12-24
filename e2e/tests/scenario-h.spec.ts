import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const API = process.env.API_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR;
const BE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../BE');

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Mã thật chỉ in ra terminal BE: đặt mã đã biết cho lần gửi gần nhất (BE/src/db/e2e-school-code.ts). */
function setKnownCode(email: string, code: string) {
  execFileSync('npx', ['tsx', 'src/db/e2e-school-code.ts', email, code], { cwd: BE_DIR, stdio: 'inherit', shell: true });
}

/**
 * Kịch bản H — xác minh trường (F14):
 * A (HCMUTE, chưa xác minh) mở cộng đồng "Sinh viên HCMUTE" → bị khóa, bấm "Xác minh trường để tham gia"
 * → nhập email trường, nhận mã, nhập mã → quay lại cộng đồng, tham gia được → hồ sơ có huy hiệu "Đã xác minh".
 */
test('Kịch bản H — xác minh trường để vào cộng đồng nội bộ trường', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];
  const a = await test.step('A đăng ký (HCMUTE)', () => registerStudent(browser, 'H', id, errors));

  let communityPath = '';
  await test.step('A mở cộng đồng nội bộ trường: bị khóa vì chưa xác minh', async () => {
    const res = await a.page.request.get(`${API}/communities?scope=discover&q=${encodeURIComponent('Sinh viên HCMUTE')}`);
    expect(res.ok()).toBeTruthy();
    const found = ((await res.json()) as { id: string; name: string; joinBlocker: string | null }[]).find(
      (c) => c.name === 'Sinh viên HCMUTE',
    );
    expect(found?.joinBlocker).toBe('NOT_VERIFIED');
    communityPath = `/communities/${found!.id}`;
    await a.page.goto(communityPath);
    await expect(a.page.getByText(/chỉ dành cho sinh viên HCMUTE đã xác minh/)).toBeVisible();
    await shot(a.page, 'h1-gate');
    await a.page.getByRole('link', { name: 'Xác minh trường để tham gia' }).first().click();
    await expect(a.page).toHaveURL(/\/profile\/verify-school\?next=/);
  });

  await test.step('A nhập email trường và mã xác minh', async () => {
    await a.page.getByLabel('Email trường').fill(`e2e.h.${id}@student.hcmute.edu.vn`);
    await a.page.getByRole('button', { name: 'Gửi mã xác minh' }).click();
    await expect(a.page.getByRole('heading', { name: 'Nhập mã xác minh' })).toBeVisible();
    await shot(a.page, 'h2-code');
    setKnownCode(a.email, '246810');
    await a.page.getByLabel('Chữ số thứ 1').click();
    await a.page.keyboard.type('246810');
    await a.page.getByRole('button', { name: 'Xác minh', exact: true }).click();
  });

  await test.step('quay lại cộng đồng, tham gia được; hồ sơ có huy hiệu', async () => {
    await expect(a.page).toHaveURL(new RegExp(`${communityPath}$`));
    await a.page.getByRole('button', { name: 'Tham gia', exact: true }).first().click();
    // Đã là thành viên: cộng đồng hiện trong thanh điều hướng bên trái.
    const nav = a.page.getByRole('complementary', { name: 'Điều hướng chính' });
    await expect(nav.getByRole('link', { name: /^Sinh viên HCMUTE/ })).toBeVisible();

    await a.page.goto('/profile/me');
    await expect(a.page.getByText('Đã xác minh', { exact: true })).toBeVisible();
    await shot(a.page, 'h3-profile');
  });

  expect(errors).toEqual([]);
  await a.close();
});
