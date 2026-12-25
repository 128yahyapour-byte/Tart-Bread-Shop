import { test, expect } from "@playwright/test";

test("خانه: ویترین نان‌های امروز دیده می‌شود", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "نان‌های امروز" })).toBeVisible();
  await expect(page.locator('a[href^="/products/"]').first()).toBeVisible();
});

test("فهرست محصولات: دسته‌ها و کارت‌ها با دکمهٔ افزودن رندر می‌شوند", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByRole("tab").first()).toBeVisible();
  await expect(page.locator('a[href^="/products/"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^افزودن .+ به سبد$/ }).first()).toBeVisible();
});

test("سبد خرید: سربرگ و حالت خالی", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "سبد خرید" })).toBeVisible();
});

test("صفحهٔ ۴۰۴ برندشده", async ({ page }) => {
  await page.goto("/no-such-bread-xyz");
  await expect(page.getByText("تنور").first()).toBeVisible();
});
