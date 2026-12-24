// هر یک ساعت سبد رهاشدهٔ مشتری‌های عضو بررسی می‌شود: هر کس اقلامی در سبد
// ذخیره‌شده دارد و شش ساعت (قابل تنظیم در تنظیمات) سفارشی ثبت نکرده، یک‌بار
// یادآوری می‌گیرد. هر محتوای سبد فقط یک‌بار یادآوری می‌شود تا محتوایش عوض نشود.
import { createHash } from "node:crypto";

function cronToken() {
  return createHash("sha256").update(process.env.DATABASE_URL ?? "").digest("hex");
}

async function runOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/abandoned-cart-reminders`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(180000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[abandoned-cart] ${data.message}`);
}

async function runSafely() {
  try {
    await runOnce();
  } catch (error) {
    console.error(`[abandoned-cart] یادآوری سبد رهاشده ناموفق بود: ${error instanceof Error ? error.message : "خطای نامشخص"}`);
  }
}

export function startAbandonedCartScheduler() {
  if (process.env.ABANDONED_CART_DISABLED === "1" || !process.env.DATABASE_URL) {
    if (!process.env.DATABASE_URL) console.warn("[abandoned-cart] DATABASE_URL تنظیم نشده؛ یادآوری سبد رهاشده غیرفعال است.");
    return () => {};
  }

  const minutes = Number(process.env.ABANDONED_CART_INTERVAL_MINUTES) > 0
    ? Number(process.env.ABANDONED_CART_INTERVAL_MINUTES)
    : 60;
  let timer = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    timer = setTimeout(async () => {
      await runSafely();
      scheduleNext();
    }, minutes * 60 * 1000);
    timer.unref?.();
  };

  scheduleNext();
  const catchUp = setTimeout(() => {
    if (!stopped) void runSafely();
  }, 180000);
  catchUp.unref?.();
  console.log(`[abandoned-cart] یادآوری سبد رهاشده هر ${minutes} دقیقه شروع شد.`);

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (catchUp) clearTimeout(catchUp);
  };
}

// استفادهٔ مستقیم برای آزمودن: node scripts/abandoned-cart-reminder-scheduler.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  startAbandonedCartScheduler();
}
