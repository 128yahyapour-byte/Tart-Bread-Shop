// زمان‌بند پیش‌نویس‌های اشتراک هفتگی نان: هر روز ساعت SUBSCRIPTION_TIME (پیش‌فرض ۰۷:۰۰ تهران)
// مسیر داخلی همان اپ را صدا می‌زند تا برای اشتراک‌هایی که امروز روز تحویل‌شان است
// یک «پیش‌نویس سفارش» ساخته شود و پیامک یادآوری به مشتری برود.
// مسیر داخلی با هش SHA-256 همان DATABASE_URL محافظت می‌شود؛ کلید تازه‌ای لازم نیست.
import { createHash } from "node:crypto";

const TEHRAN = "Asia/Tehran";

function tehranParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TEHRAN,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return parts;
}

/** مدت (میلی‌ثانیه) تا ساعت HH:MM بعدی به وقت تهران. */
export function msUntilNext(timeText, now = new Date()) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(timeText || ""));
  if (!match) {
    throw new Error(`ساعت SUBSCRIPTION_TIME باید به شکل HH:MM باشد (مثال: 07:00)؛ مقدار «${timeText}» نامعتبر است.`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const parts = tehranParts(now);
  const nowInTehran = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
    now.getUTCMilliseconds()
  );
  let target = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), hour, minute, 0, 0);
  if (target <= nowInTehran) target += 86400000;
  return target - nowInTehran;
}

function cronToken() {
  return createHash("sha256").update(process.env.DATABASE_URL ?? "").digest("hex");
}

async function runOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/subscriptions/drafts`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[subscriptions] ${data.message}`);
}

async function runB2BWeeklyOnce() {
  const port = process.env.PORT || "3000";
  const response = await fetch(`http://127.0.0.1:${port}/internal/b2b-weekly/drafts`, {
    method: "POST",
    headers: { "x-tart-cron": cronToken() },
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.message || `پاسخ سرور ${response.status}`);
  console.log(`[b2b-weekly] ${data.message}`);
}

async function runSafely() {
  try {
    await runOnce();
  } catch (err) {
    console.error(`[subscriptions] ساخت پیش‌نویس‌های امروز ناموفق بود: ${err.message}`);
  }
  try {
    await runB2BWeeklyOnce();
  } catch (err) {
    console.error(`[b2b-weekly] پیش‌نویس‌های سفارش هفتگی عمده ناموفق بود: ${err.message}`);
  }
}

/** زمان‌بند را راه می‌اندازد؛ تابع توقف را برمی‌گرداند. */
export function startSubscriptionScheduler() {
  if (process.env.SUBSCRIPTIONS_DISABLED === "1") {
    console.log("[subscriptions] زمان‌بند اشتراک هفتگی با SUBSCRIPTIONS_DISABLED=1 غیرفعال شد.");
    return () => {};
  }
  if (!process.env.DATABASE_URL) {
    console.warn("[subscriptions] متغیر DATABASE_URL تنظیم نشده؛ زمان‌بند اشتراک هفتگی غیرفعال است.");
    return () => {};
  }

  const time = process.env.SUBSCRIPTION_TIME || "07:00";
  let timer = null;
  let catchUp = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    let delay;
    try {
      delay = msUntilNext(time);
    } catch (err) {
      console.error(`[subscriptions] ${err.message}`);
      return;
    }
    console.log(`[subscriptions] بررسی بعدی: ${new Date(Date.now() + delay).toISOString()} (ساعت ${time} به وقت تهران)`);
    timer = setTimeout(async () => {
      await runSafely();
      scheduleNext();
    }, delay);
    if (timer.unref) timer.unref();
  };

  scheduleNext();

  // اگر اپ هنگام ساعت مقرر خاموش بوده، دو دقیقه بعد از بالا آمدن همین روز تلافی می‌شود.
  // اجرای دوباره بی‌خطر است: برای هر اشتراک در هر روز فقط یک پیش‌نویس ساخته می‌شود.
  catchUp = setTimeout(async () => {
    if (stopped) return;
    await runSafely();
  }, 120000);
  if (catchUp.unref) catchUp.unref();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (catchUp) clearTimeout(catchUp);
  };
}

// استفادهٔ مستقیم برای آزمودن: node scripts/subscription-scheduler.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  startSubscriptionScheduler();
}
