// نقطهٔ شروع کانتینر نان تارت — دو حالت:
//
// ۱) حالت پلتفرم (PLATFORM_NGINX=1؛ روی اپ لیارا ۱۲۸۱۲۸):
//    nginx جلوی همهٔ دامنه‌ها روی پورت روتر می‌ایستد و فروشگاه Next پشت پرده
//    روی ۱۲۷.۰.۰.۱:$STORE_PORT (پیش‌فرض ۳۰۰۱) بالا می‌آید. زمان‌بندها هم کنارشان.
//
// ۲) حالت ساده (پیش‌نمایش FreeMilk و اجرای محلی):
//    فقط فروشگاه Next مستقیم روی پورت $PORT روتر — رفتار قدیمی که در هر محیطی
//    بدون nginx کار می‌کند. nginx صرفاً برای ادغام دامنه‌ها روی لیارا لازم است.
import { spawn } from "node:child_process";

let stopping = false;

const PLATFORM = process.env.PLATFORM_NGINX === "1";

async function runPlatform() {
  const storePort = process.env.STORE_PORT || "3001";
  const nginx = spawn("nginx", ["-g", "daemon off;"], { stdio: "inherit" });
  nginx.on("error", (err) => {
    console.error(`اجرای nginx ناموفق بود: ${err.message}`);
    process.exit(1);
  });
  nginx.on("exit", (code) => {
    if (!stopping) {
      console.error(`nginx خارج شد (کد ${code})؛ کانتینر پایین می‌آید.`);
      process.exit(code ?? 1);
    }
  });
  // پیش از بالا آمدن فروشگاه، پورت داخلی آن جدا از پورت روتر تنظیم می‌شود.
  process.env.PORT = storePort;
  process.env.HOSTNAME = process.env.STORE_HOST || "127.0.0.1";
  await import("./start-with-backup.mjs");
}

if (PLATFORM) {
  await runPlatform();
} else {
  await import("./start-with-backup.mjs");
}

process.on("SIGTERM", () => {
  stopping = true;
});
process.on("SIGINT", () => {
  stopping = true;
});
