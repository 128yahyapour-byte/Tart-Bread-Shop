// هر ۱۰ دقیقه صندوق پیامک‌های دریافتی را می‌خواند تا «۱۱» (انصراف) و «۱۲»
// (فعال‌سازی مجدد) بی‌درنگ اعمال شوند.
import { createHash } from "node:crypto";

function cronToken() {
  return createHash("sha256").update(process.env.DATABASE_URL ?? "").digest("hex");
}

async function runOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/sms-optout`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(60000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[sms-optout] ${data.message}`);
}

async function runSafely() {
  try {
    await runOnce();
  } catch (error) {
    console.error(`[sms-optout] همگام‌سازی ناموفق بود: ${error instanceof Error ? error.message : "خطای نامشخص"}`);
  }
}

export function startSmsInboxScheduler() {
  if (process.env.SMS_INBOX_DISABLED === "1" || !process.env.DATABASE_URL) {
    if (!process.env.DATABASE_URL) console.warn("[sms-optout] DATABASE_URL تنظیم نشده؛ همگام‌سازی پیام‌های دریافتی غیرفعال است.");
    return () => {};
  }

  const minutes = Number(process.env.SMS_INBOX_INTERVAL_MINUTES) > 0 ? Number(process.env.SMS_INBOX_INTERVAL_MINUTES) : 10;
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
  }, 120000);
  catchUp.unref?.();
  console.log(`[sms-optout] همگام‌سازی هر ${minutes} دقیقه شروع شد.`);

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
