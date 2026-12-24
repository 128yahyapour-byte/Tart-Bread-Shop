// نقطهٔ شروع کانتینر: زمان‌بندهای پشتیبان‌گیری، اشتراک هفتگی، یادآوری عمده،
// پیامک‌های دریافتی و استعلام ساعتی تحویل پیامک‌ها در کنار Next بالا می‌آیند.
// سرور اصلی همان server.js خروجی standalone است و سیگنال‌های توقف به آن منتقل می‌شوند.
import { spawn } from "node:child_process";
import { startBackupScheduler } from "./backup-scheduler.mjs";
import { startSubscriptionScheduler } from "./subscription-scheduler.mjs";
import { startWholesaleReminderScheduler } from "./wholesale-reminder-scheduler.mjs";
import { startSmsInboxScheduler } from "./sms-inbox-scheduler.mjs";
import { startSmsDeliveryScheduler } from "./sms-delivery-scheduler.mjs";
import { startAbandonedCartScheduler } from "./abandoned-cart-reminder-scheduler.mjs";

const stopScheduler = startBackupScheduler();
const stopSubscriptions = startSubscriptionScheduler();
const stopWholesaleReminders = startWholesaleReminderScheduler();
const stopSmsInbox = startSmsInboxScheduler();
const stopSmsDelivery = startSmsDeliveryScheduler();
const stopAbandonedCart = startAbandonedCartScheduler();

function stopAll() {
  stopScheduler();
  stopSubscriptions();
  stopWholesaleReminders();
  stopSmsInbox();
  stopSmsDelivery();
  stopAbandonedCart();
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
