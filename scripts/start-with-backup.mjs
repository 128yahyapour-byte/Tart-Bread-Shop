// نقطهٔ شروع کانتینر: زمان‌بندهای پشتیبان‌گیری، اشتراک هفتگی و یادآوری عمده در کنار Next بالا می‌آیند.
// سرور اصلی همان server.js خروجی standalone است و سیگنال‌های توقف به آن منتقل می‌شوند.
import { spawn } from "node:child_process";
import { startBackupScheduler } from "./backup-scheduler.mjs";
import { startSubscriptionScheduler } from "./subscription-scheduler.mjs";
import { startWholesaleReminderScheduler } from "./wholesale-reminder-scheduler.mjs";

const stopScheduler = startBackupScheduler();
const stopSubscriptions = startSubscriptionScheduler();
const stopWholesaleReminders = startWholesaleReminderScheduler();

function stopAll() {
  stopScheduler();
  stopSubscriptions();
  stopWholesaleReminders();
}

const server = spawn(process.execPath, ["server.js"], { stdio: "inherit", env: process.env });

let stopping = false;
function forward(signal) {
  if (stopping) return;
  stopping = true;
  stopAll();
  try {
    server.kill(signal);
  } catch {
    /* بی‌اهمیت */
  }
}

process.on("SIGTERM", () => forward("SIGTERM"));
process.on("SIGINT", () => forward("SIGINT"));

server.on("error", (err) => {
  console.error(`اجرای سرور ناموفق بود: ${err.message}`);
  stopAll();
  process.exit(1);
});

server.on("exit", (code) => {
  stopAll();
  process.exit(code === null ? 0 : code);
});
