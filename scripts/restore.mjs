// بازیابی پشتیبان روی پایگاه‌دادهٔ فعلی (روی تولید با احتیاط؛ ابتدا پشتیبان تازه بگیرید)
// اجرا: node scripts/restore.mjs /data/backups/tart-<stamp>.sql.gz
// فایل gzip مستقیم به psql ریخته می‌شود؛ هیچ ابزار بیرونی یا gunzip لازم نیست.
import { spawn } from "node:child_process";
import { createGunzip } from "node:zlib";
import { createReadStream, existsSync } from "node:fs";
import { pgEnvFromUrl } from "./backup.mjs";

export function restoreBackup(filePath) {
  return new Promise((resolve, reject) => {
    const databaseUrl = process.env.DATABASE_URL ?? "";
    if (!databaseUrl) return reject(new Error("متغیر DATABASE_URL تنظیم نشده است."));
    if (!filePath) return reject(new Error("مسیر فایل پشتیبان را بدهید؛ مثال: node scripts/restore.mjs /data/backups/tart-2026-12-18T02-15-00Z.sql.gz"));
    if (!existsSync(filePath)) return reject(new Error(`فایل پشتیبان پیدا نشد: ${filePath}`));

    const env = pgEnvFromUrl(databaseUrl);
    const child = spawn("psql", ["-v", "ON_ERROR_STOP=1", "--single-transaction", "-q", "-f", "-"], {
      env,
      stdio: ["pipe", "inherit", "pipe"],
    });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (err) => reject(new Error(`اجرای psql ناموفق بود: ${err.message}`)));
    child.on("close", (code) => {
      if (code === 0) return resolve({ file: filePath });
      const tail = stderr.trim().split("\n").slice(-3).join(" | ");
      reject(new Error(`بازیابی با کد ${code} ناموفق بود${tail ? `: ${tail}` : ""}`));
    });

    const gunzip = createReadStream(filePath).pipe(createGunzip());
    gunzip.on("error", (err) => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* بی‌اهمیت */
      }
      reject(new Error(`خواندن فایل پشتیبان ناموفق بود: ${err.message}`));
    });
    gunzip.pipe(child.stdin);
  });
}

// اجرای مستقیم: node scripts/restore.mjs <مسیر فایل>
if (import.meta.url === `file://${process.argv[1]}`) {
  restoreBackup(process.argv[2])
    .then((result) => console.log(`بازیابی انجام شد: ${result.file}`))
    .catch((err) => {
      console.error(`بازیابی ناموفق بود: ${err.message}`);
      process.exit(1);
    });
}
