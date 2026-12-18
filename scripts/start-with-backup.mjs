// نقطهٔ شروع کانتینر: زمان‌بند پشتیبان‌گیری روزانه در کنار سرور Next بالا می‌آید.
// سرور اصلی همان server.js خروجی standalone است و سیگنال‌های توقف به آن منتقل می‌شوند.
import { spawn } from "node:child_process";
import { startBackupScheduler } from "./backup-scheduler.mjs";

const stopScheduler = startBackupScheduler();

const server = spawn(process.execPath, ["server.js"], { stdio: "inherit", env: process.env });

let stopping = false;
function forward(signal) {
  if (stopping) return;
  stopping = true;
  stopScheduler();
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
  stopScheduler();
  process.exit(1);
});

server.on("exit", (code) => {
  stopScheduler();
  process.exit(code === null ? 0 : code);
});
