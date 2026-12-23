import { test, expect } from "@playwright/test";

test("خانه: پیشنهادهای فروشگاه دیده می‌شود", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("پیشنهاد برای شما").first()).toBeVisible();
});

test("فهرست محصولات: کارت‌ها با دکمهٔ انتخاب رندر می‌شوند", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByText("مشاهده و انتخاب").first()).toBeVisible();
});

test("سبد خرید: سربرگ و حالت خالی", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "سبد خرید" })).toBeVisible();
});

test("صفحهٔ ۴۰۴ برندشده", async ({ page }) => {
  await page.goto("/no-such-bread-xyz");
  await expect(page.getByText("تنور").first()).toBeVisible();
});
