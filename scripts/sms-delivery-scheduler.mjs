// هر یک ساعت وضعیت تحویل پیامک‌های ارسالی را از فراپیامک استعلام می‌کند تا
// مدیر بدون لمس دکمهٔ «استعلام تحویل» نتیجهٔ رسیدن به گوشی را ببیند.
import { createHash } from "node:crypto";

function cronToken() {
  return createHash("sha256").update(process.env.DATABASE_URL ?? "").digest("hex");
}

async function runOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/sms-delivery`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(180000)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[sms-delivery] ${data.message}`);
}

async function runSafely() {
  try {
    await runOnce();
  } catch (error) {
    console.error(`[sms-delivery] استعلام تحویل ناموفق بود: ${error instanceof Error ? error.message : "خطای نامشخص"}`);
  }
}

export function startSmsDeliveryScheduler() {
  if (process.env.SMS_DELIVERY_DISABLED === "1" || !process.env.DATABASE_URL) {
    if (!process.env.DATABASE_URL) console.warn("[sms-delivery] DATABASE_URL تنظیم نشده؛ استعلام خودکار تحویل غیرفعال است.");
    return () => {};
  }

  const minutes = Number(process.env.SMS_DELIVERY_INTERVAL_MINUTES) > 0
    ? Number(process.env.SMS_DELIVERY_INTERVAL_MINUTES)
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
  console.log(`[sms-delivery] استعلام خودکار تحویل هر ${minutes} دقیقه شروع شد.`);

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (catchUp) clearTimeout(catchUp);
  };
}
