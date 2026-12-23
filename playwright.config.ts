import { defineConfig, devices } from "@playwright/test";

/**
 * تست‌های E2E روی نسخهٔ production بدون دیتابیس اجرا می‌شوند؛ صفحه‌ها با
 * دادهٔ پیش‌فرض (fallback) رندر می‌شوند. تنها سناریوهای پایدار و عمومی.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:3000",
    ...devices["Desktop Chrome"]
  },
  webServer: {
    command: "npm run build && npm start",
    url: "http://127.0.0.1:3000",
    timeout: 420_000,
    reuseExistingServer: !process.env.CI
  }
});
