import { defineConfig, devices } from '@playwright/test';

/**
 * E2E cho 2 kịch bản demo (PRD mục 43) trên BE thật.
 * Cần BE (cổng 3000, đã seed) và FE (cổng 5173, gọi BE thật) đang chạy — xem e2e/README.md.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  globalTeardown: './global-teardown.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    locale: 'vi-VN',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    // Chậm lại cho người xem theo kịp khi quay video: E2E_SLOWMO=300
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 0) },
    // E2E_VIDEO=1: quay video mọi lần chạy (mỗi người dùng một video) — làm video dự phòng cho buổi demo
    video: process.env.E2E_VIDEO ? { mode: 'on', size: { width: 1280, height: 900 } } : 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // Trên máy không tải Chromium của Playwright thì dùng trình duyệt có sẵn: PW_CHANNEL=msedge hoặc chrome
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, channel: process.env.PW_CHANNEL || undefined },
    },
  ],
});
