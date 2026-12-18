// زمان‌بند پشتیبان‌گیری روزانه: هر شب ساعت BACKUP_TIME (پیش‌فرض ۰۲:۱۵ به وقت تهران)
// یک pg_dump کامل می‌گیرد، روی دیسک gzip می‌کند و نسخه‌های قدیمی‌تر از ۳۰ روز را پاک می‌کند.
// تست بازیابی هر RESTORE_TEST_EVERY_DAYS روز (پیش‌فرض ۷) یک‌بار و روی پایگاه‌دادهٔ موقت انجام می‌شود.
// هیچ سرویس پشتیبان بیرونی در کار نیست؛ همه‌چیز داخل همین اپ و روی دیسک خودش است.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { backupDir, runBackup } from "./backup.mjs";
import { latestBackup, runRestoreTest } from "./restore-test.mjs";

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
  if (!match) throw new Error(`ساعت BACKUP_TIME باید به شکل HH:MM باشد (مثال: 02:15)؛ مقدار «${timeText}» نامعتبر است.`);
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

function statePath() {
  return join(backupDir(), ".restore-test.json");
}

function lastRestoreTestAt() {
  try {
    const state = JSON.parse(readFileSync(statePath(), "utf8"));
    const value = Number(state.lastTestAt);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function markRestoreTest(now = Date.now()) {
  mkdirSync(backupDir(), { recursive: true, mode: 0o700 });
  writeFileSync(
    statePath(),
    JSON.stringify({ lastTestAt: now, lastTestDate: new Date(now).toISOString() }),
    { mode: 0o600 }
  );
}

function restoreTestEveryDays() {
  const n = Number(process.env.RESTORE_TEST_EVERY_DAYS ?? 7);
  return Number.isFinite(n) && n > 0 ? n : 7;
}

function shouldRunRestoreTest(now = Date.now()) {
  return now - lastRestoreTestAt() >= restoreTestEveryDays() * 86400000;
}

/** اگر از آخرین پشتیبان بیش از ۲۴ ساعت گذشته (یا پشتیبانی نیست)، یک پشتیبان جبرانی گرفته می‌شود. */
function needsCatchUpBackup() {
  const latest = latestBackup();
  return !latest || Date.now() - latest.mtimeMs >= 86400000;
}

async function runNightly() {
  try {
    const result = await runBackup();
    if (result) {
      const kb = Math.round(result.size / 1024);
      console.log(
        `[backup] پشتیبان روزانه ساخته شد: ${result.file} (${kb} کیلوبایت)؛ ${result.removed} فایل قدیمی‌تر از ${result.retentionDays} روز پاک شد.`
      );
    }
  } catch (err) {
    console.error(`[backup] پشتیبان‌گیری شبانه ناموفق بود: ${err.message}`);
  }

  const now = Date.now();
  if (shouldRunRestoreTest(now)) {
    try {
      const result = await runRestoreTest();
      markRestoreTest(now);
      console.log(`[backup] ${result.message}`);
    } catch (err) {
      console.error(`[backup] تست دورهٔ بازیابی ناموفق بود: ${err.message}`);
    }
  }
}

/** زمان‌بند را راه می‌اندازد؛ تابع توقف را برمی‌گرداند. */
export function startBackupScheduler() {
  if (process.env.BACKUP_DISABLED === "1") {
    console.log("[backup] پشتیبان‌گیری با BACKUP_DISABLED=1 غیرفعال شد.");
    return () => {};
  }
  if (!process.env.DATABASE_URL) {
    console.warn("[backup] متغیر DATABASE_URL تنظیم نشده؛ پشتیبان‌گیری روزانه غیرفعال است.");
    return () => {};
  }

  const time = process.env.BACKUP_TIME || "02:15";
  let timer = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    let delay;
    try {
      delay = msUntilNext(time);
    } catch (err) {
      console.error(`[backup] ${err.message}`);
      return;
    }
    console.log(
      `[backup] پشتیبان‌گیری بعدی: ${new Date(Date.now() + delay).toISOString()} (ساعت ${time} به وقت تهران)`
    );
    timer = setTimeout(async () => {
      await runNightly();
      scheduleNext();
    }, delay);
  };

  scheduleNext();

  // پشتیبان جبرانی اگر هنگام زمان مقرر اپ خاموش بوده است
  if (needsCatchUpBackup()) {
    const catchUp = setTimeout(async () => {
      if (stopped) return;
      console.log("[backup] پشتیبان تازه‌ای در ۲۴ ساعت گذشته نبود؛ پشتیبان جبرانی گرفته می‌شود.");
      try {
        const result = await runBackup();
        if (result) {
          console.log(`[backup] پشتیبان جبرانی ساخته شد: ${result.file} (${Math.round(result.size / 1024)} کیلوبایت).`);
        }
      } catch (err) {
        console.error(`[backup] پشتیبان جبرانی ناموفق بود: ${err.message}`);
      }
    }, 120000);
    if (catchUp.unref) catchUp.unref();
  }

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

// استفادهٔ مستقیم برای آزمودن زمان‌بندی: node scripts/backup-scheduler.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(backupDir())) {
    try {
      mkdirSync(backupDir(), { recursive: true, mode: 0o700 });
    } catch {
      /* پوشه هنگام پشتیبان‌گیری ساخته می‌شود */
    }
  }
  startBackupScheduler();
}
