import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Kiểm tra giao diện tự động theo FE/design.md, trên dữ liệu seed:
 * - Tương phản chữ đạt WCAG AA (axe, chỉ quy tắc color-contrast), cả theme tối và sáng.
 * - Không tràn ngang, không bị cắt ở mép phải: 360px, 768px (admin) và 1280px.
 * - Không chữ in hoa bằng text-transform, không font-weight 700 (§4: chỉ 400/500/600).
 * - Màn hẹp (360px): phần tử bấm được có vùng chạm ≥ 44px (§9). Miễn: link chữ nằm trong câu,
 *   link ảnh đại diện / tên tác giả (đã ≥ 24px theo WCAG 2.5.8 và trùng đích với link khác).
 */

const PASSWORD = 'demo1234';
const STUDENT_PAGES = ['/', '/search?q=react', '/me/requests', '/me/requests?tab=friends', '/messages', '/communities', '/profile/me', '/profile/me?tab=saved'];
const API = process.env.API_URL ?? 'http://localhost:3000';
const ADMIN_PAGES = ['/admin', '/admin/users', '/admin/posts', '/admin/reports'];

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.locator('input[name=email]').fill(email);
  await page.locator('input[name=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập vào UniSpace' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Trang có id sinh lúc seed: tab Thành viên của cộng đồng đầu tiên demo đã tham gia. */
async function studentPages(page: Page) {
  const res = await page.request.get(`${API}/communities?scope=joined`);
  expect(res.ok()).toBe(true);
  const [first] = (await res.json()) as { id: string }[];
  return [...STUDENT_PAGES, `/communities/${first.id}?tab=members`];
}

async function settle(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  // Chờ skeleton biến mất để đo trên nội dung thật.
  await expect(page.locator('[aria-label^="Đang tải"]')).toHaveCount(0);
}

/** Lỗi tương phản theo axe, gộp thành chuỗi dễ đọc khi test hỏng. */
async function contrastViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  return violations.flatMap((violation) =>
    violation.nodes.map((node) => `${node.target.join(' ')} — ${node.any[0]?.message ?? violation.help}`),
  );
}

/** Các quy tắc đọc được từ computed style: tràn ngang, uppercase, độ đậm 700+. */
async function styleIssues(page: Page) {
  return page.evaluate(() => {
    const issues: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) issues.push(`tràn ngang: ${doc.scrollWidth}px > ${doc.clientWidth}px`);
    const label = (el: Element) => `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`;
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (!(el instanceof HTMLElement) || !el.offsetParent || !el.textContent?.trim()) continue;
      const style = getComputedStyle(el);
      if (style.textTransform === 'uppercase') issues.push(`uppercase: ${label(el)}`);
      if (Number(style.fontWeight) >= 700) issues.push(`font-weight ${style.fontWeight}: ${label(el)}`);
    }
    // Khung cha overflow: hidden che mất phần tràn nên scrollWidth không phát hiện được. Bỏ qua vùng chủ đích cuộn ngang và phần chỉ dành cho trình đọc màn hình (clip-path / clip), và chữ rút gọn bằng dấu … có chủ đích.
    const scrolls = (el: Element | null): boolean =>
      !!el && el !== document.body && (['auto', 'scroll'].includes(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth ? true : scrolls(el.parentElement));
    const clipped = (el: Element | null): boolean =>
      !!el && el !== document.body && (getComputedStyle(el).clipPath !== 'none' || getComputedStyle(el).clip !== 'auto' || getComputedStyle(el).textOverflow === 'ellipsis' || clipped(el.parentElement));
    for (const el of Array.from(document.querySelectorAll('main *'))) {
      const rect = el.getBoundingClientRect();
      if (rect.width && rect.right > innerWidth + 1 && !scrolls(el.parentElement) && !clipped(el)) issues.push(`bị cắt ở mép phải: ${label(el)}`);
    }
    return [...new Set(issues)];
  });
}

/** Phần tử bấm được nhỏ hơn 44×44px ở màn hẹp (trừ các trường hợp miễn ghi ở đầu file). */
async function smallTargets(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const selector = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [tabindex="0"]';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || getComputedStyle(el).visibility === 'hidden') continue;
      if (rect.width >= 44 && rect.height >= 44) continue;
      const style = getComputedStyle(el);
      // Link chữ trong câu / dòng thông tin tác giả (WCAG 2.5.8 miễn trừ); chip cộng đồng cao 26px, vẫn ≥ 24px.
      if (el.tagName === 'A' && (style.display === 'inline' || /authorName|avatarLink|chipCommunity|name\b/.test(el.className))) continue;
      // Ô checkbox/radio gốc: vùng chạm là cả nhãn bao quanh.
      if (el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type) && el.closest('label')) continue;
      out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(rect.width)}×${Math.round(rect.height)}`);
    }
    return [...new Set(out)];
  });
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`UI audit — theme ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('unispace-theme', value), theme);
    });

    test('trang sinh viên: tương phản, kiểu chữ, không tràn ngang (1280px)', async ({ page }) => {
      await login(page, 'demo@studyhub.vn');
      for (const path of await studentPages(page)) {
        await settle(page, path);
        expect.soft(await contrastViolations(page), `tương phản ${path}`).toEqual([]);
        expect.soft(await styleIssues(page), `kiểu chữ / tràn ${path}`).toEqual([]);
      }
    });

    test('trang admin: tương phản, kiểu chữ, không tràn ngang (1280px)', async ({ page }) => {
      await login(page, 'admin@studyhub.vn');
      for (const path of ADMIN_PAGES) {
        await settle(page, path);
        expect.soft(await contrastViolations(page), `tương phản ${path}`).toEqual([]);
        expect.soft(await styleIssues(page), `kiểu chữ / tràn ${path}`).toEqual([]);
      }
    });
  });
}

test('màn hẹp 360px: vùng chạm ≥ 44px, không tràn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, 'demo@studyhub.vn');
  for (const path of await studentPages(page)) {
    await settle(page, path);
    expect.soft(await smallTargets(page), `vùng chạm ${path}`).toEqual([]);
    expect.soft(await styleIssues(page), `kiểu chữ / tràn ${path}`).toEqual([]);
  }
});

for (const width of [360, 768]) {
  test(`trang admin ${width}px: nội dung không bị cắt`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, 'admin@studyhub.vn');
    for (const path of [...ADMIN_PAGES, '/admin/communities', '/admin/universities']) {
      await settle(page, path);
      expect.soft(await styleIssues(page), `kiểu chữ / tràn ${path}`).toEqual([]);
    }
  });
}

test('màn hẹp 360px: bấm chuông thì danh sách thông báo nằm trong màn hình', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, 'demo@studyhub.vn');
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  await expect(page.getByRole('region', { name: 'Danh sách thông báo' })).toBeInViewport({ ratio: 1 });
});
