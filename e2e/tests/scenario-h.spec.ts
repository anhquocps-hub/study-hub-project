import { expect, test, type Page } from '@playwright/test';
import { registerStudent, runId } from './helpers';

const API = process.env.API_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/**
 * Kịch bản H — đăng ký bằng email trường (F14b):
 * email ngoài trường bị từ chối kèm danh sách trường → A đăng ký bằng email trường, nhập mã, chọn ngành
 * → vào được cộng đồng nội bộ trường ngay → hồ sơ có huy hiệu "Đã xác minh", trường không sửa được.
 */
test('Kịch bản H — đăng ký bằng email trường', async ({ browser }) => {
  const id = runId();
  const errors: string[] = [];

  await test.step('email ngoài trường thì không đăng ký được', async () => {
    const page = await browser.newPage();
    await page.goto('/register');
    await page.locator('input[name=email]').fill(`e2e-h-${id}@gmail.com`);
    await page.locator('input[name=password]').focus();
    await expect(page.getByText('Chỉ nhận email sinh viên của các trường được hỗ trợ.')).toBeVisible();
    await expect(page.getByText('@student.hcmute.edu.vn')).toBeVisible();
    await shot(page, 'h1-unsupported');
    const res = await page.request.post(`${API}/auth/register`, {
      data: { fullName: 'E2E Gmail', email: `e2e-h-${id}@gmail.com`, password: 'Demo@12345', acceptTerms: true },
    });
    expect(res.status()).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe('SCHOOL_EMAIL_REQUIRED');
    await page.close();
  });

  const a = await test.step('A đăng ký bằng email HCMUTE và nhập mã', () => registerStudent(browser, 'H', id, errors));

  await test.step('A vào được cộng đồng nội bộ trường ngay', async () => {
    const res = await a.page.request.get(`${API}/communities?scope=discover&q=${encodeURIComponent('Sinh viên HCMUTE')}`);
    expect(res.ok()).toBeTruthy();
    const found = ((await res.json()) as { id: string; name: string; joinBlocker: string | null }[]).find(
      (c) => c.name === 'Sinh viên HCMUTE',
    );
    expect(found?.joinBlocker).toBeNull();
    await a.page.goto(`/communities/${found!.id}`);
    await a.page.getByRole('button', { name: 'Tham gia', exact: true }).first().click();
    // Đã là thành viên: cộng đồng hiện trong thanh điều hướng bên trái.
    const nav = a.page.getByRole('complementary', { name: 'Điều hướng chính' });
    await expect(nav.getByRole('link', { name: /^Sinh viên HCMUTE/ })).toBeVisible();
  });

  await test.step('hồ sơ có huy hiệu, trường chỉ để xem', async () => {
    await a.page.goto('/profile/me');
    await expect(a.page.getByText('Đã xác minh', { exact: true })).toBeVisible();
    await shot(a.page, 'h2-profile');
    await a.page.goto('/profile/edit');
    await expect(a.page.getByLabel('Trường đại học')).toHaveJSProperty('readOnly', true);
  });

  expect(errors).toEqual([]);
  await a.close();
});
