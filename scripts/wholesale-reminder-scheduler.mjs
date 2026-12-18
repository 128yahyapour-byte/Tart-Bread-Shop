// هر روز ساعت ۰۹:۰۰ تهران برای فاکتورهای سررسیدشده یا سه روز آینده پیامک یادآوری می‌فرستد.
import { createHash } from "node:crypto";
import { msUntilNext } from "./subscription-scheduler.mjs";

function cronToken() {
  return createHash("sha256").update(process.env.DATABASE_URL ?? "").digest("hex");
}

async function runOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/wholesale-reminders`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(60000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[wholesale-reminders] ${data.message}`);
}

async function runSafely() {
  try {
    await runOnce();
  } catch (error) {
    console.error(`[wholesale-reminders] ارسال یادآوری ناموفق بود: ${error instanceof Error ? error.message : "خطای نامشخص"}`);
  }
}

export function startWholesaleReminderScheduler() {
  if (process.env.WHOLESALE_REMINDERS_DISABLED === "1" || !process.env.DATABASE_URL) {
    if (!process.env.DATABASE_URL) console.warn("[wholesale-reminders] DATABASE_URL تنظیم نشده؛ یادآوری‌ها غیرفعال‌اند.");
    return () => {};
  }

  const time = process.env.WHOLESALE_REMINDER_TIME || "09:00";
  let timer = null;
  let catchUp = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    let delay;
    try {
      delay = msUntilNext(time);
    } catch (error) {
      console.error(`[wholesale-reminders] ${error instanceof Error ? error.message : "زمان‌بندی نامعتبر است."}`);
      return;
    }
    console.log(`[wholesale-reminders] بررسی بعدی: ${new Date(Date.now() + delay).toISOString()} (ساعت ${time} تهران)`);
    timer = setTimeout(async () => {
      await runSafely();
      scheduleNext();
    }, delay);
    timer.unref?.();
  };

  scheduleNext();
  catchUp = setTimeout(() => {
    if (!stopped) void runSafely();
  }, 120000);
  catchUp.unref?.();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (catchUp) clearTimeout(catchUp);
  };
}
