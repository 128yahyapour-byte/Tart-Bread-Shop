// پشتیبان‌گیری روزانهٔ پایگاه‌داده روی دیسک سرور شخصی (بدون هیچ سرویس پشتیبان بیرونی)
// اجرا: node scripts/backup.mjs  (یا خودکار، هر شب از scripts/backup-scheduler.mjs)
// pg_dump نسخهٔ ۱۸ در تصویر Docker نصب است؛ رشتهٔ اتصال فقط از DATABASE_URL می‌آید.
import { spawn } from "node:child_process";
import { createGzip } from "node:zlib";
import {
  createWriteStream,
  mkdirSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";

export function backupDir() {
  return process.env.BACKUP_DIR || "/data/backups";
}

export function retentionDays() {
  const n = Number(process.env.BACKUP_RETENTION_DAYS ?? 30);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/** رشتهٔ اتصال را به متغیرهای محیطی libpq تبدیل می‌کند تا رمز در فهرست پردازه‌ها دیده نشود. */
export function pgEnvFromUrl(databaseUrl) {
  const url = new URL(databaseUrl);
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("رشتهٔ اتصال پایگاه‌داده باید با postgres:// شروع شود.");
  }
  const env = {
    ...process.env,
    PGHOST: decodeURIComponent(url.hostname),
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.replace(/^\//, "")) || "postgres",
    PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT || "15",
  };
  const sslmode = url.searchParams.get("sslmode");
  if (sslmode) env.PGSSLMODE = sslmode;
  return env;
}

function stamp() {
  // مثل 2026-12-18T05-30-12Z (بدون نویسه‌هایی که در نام فایل مشکل‌سازند)
  return new Date().toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
}

function runPgDump(env, outputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "pg_dump",
      ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--format=plain"],
      { env, stdio: ["ignore", "pipe", "pipe"] }
    );
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    let settled = false;
    let childCode = null;
    let streamDone = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const finish = () => {
      if (settled || childCode === null || !streamDone) return;
      if (childCode === 0) {
        settled = true;
        resolve();
      }
    };

    child.on("error", (err) => fail(new Error(`اجرای pg_dump ناموفق بود: ${err.message}`)));
    child.on("close", (code) => {
      childCode = code;
      if (code !== 0) {
        const tail = stderr.trim().split("\n").slice(-3).join(" | ");
        fail(new Error(`pg_dump با کد ${code} خارج شد${tail ? `: ${tail}` : ""}`));
      } else {
        finish();
      }
    });

    const out = createWriteStream(outputPath, { mode: 0o600 });
    out.on("error", (err) => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* بی‌اهمیت */
      }
      fail(new Error(`نوشتن فایل پشتیبان ناموفق بود: ${err.message}`));
    });
    out.on("close", () => {
      streamDone = true;
      finish();
    });

    const gz = createGzip({ level: 9 });
    gz.on("error", (err) => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* بی‌اهمیت */
      }
      fail(err);
    });
    child.stdout.pipe(gz).pipe(out);
  });
}

/** فایل‌های پشتیبان قدیمی‌تر از بازهٔ نگه‌داری (و فایل‌های نیمه‌کارهٔ کهنه) را پاک می‌کند. */
export function pruneBackups(dir, days = retentionDays()) {
  const cutoff = Date.now() - days * 86400000;
  const partialCutoff = Date.now() - 86400000;
  let removed = 0;
  let entries = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return 0;
  }
  for (const name of entries) {
    const path = join(dir, name);
    const isBackup = /^tart-.*\.sql\.gz$/.test(name);
    const isPartial = /^tart-.*\.sql\.gz\.partial$/.test(name);
    if (!isBackup && !isPartial) continue;
    try {
      const st = statSync(path);
      if (!st.isFile()) continue;
      if (isBackup && st.mtimeMs < cutoff) {
        unlinkSync(path);
        removed += 1;
      } else if (isPartial && st.mtimeMs < partialCutoff) {
        unlinkSync(path);
      }
    } catch {
      /* فایل ممکن است هم‌زمان پاک شده باشد */
    }
  }
  return removed;
}

/** یک پشتیبان کامل (ساختار و داده‌ها) می‌گیرد، gzip می‌کند و روی دیسک می‌نویسد. */
export async function runBackup() {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl) {
    console.warn("[backup] متغیر DATABASE_URL تنظیم نشده؛ پشتیبان‌گیری انجام نشد.");
    return null;
  }

  const dir = backupDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const final = join(dir, `tart-${stamp()}.sql.gz`);
  const partial = `${final}.partial`;
  const env = pgEnvFromUrl(databaseUrl);

  try {
    await runPgDump(env, partial);
    renameSync(partial, final);
  } catch (err) {
    try {
      unlinkSync(partial);
    } catch {
      /* بی‌اهمیت */
    }
    throw err;
  }

  const size = statSync(final).size;
  const removed = pruneBackups(dir, retentionDays());
  return { file: final, size, removed, retentionDays: retentionDays() };
}

// اجرای مستقیم: node scripts/backup.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  runBackup()
    .then((result) => {
      if (!result) process.exit(1);
      const kb = Math.round(result.size / 1024);
      console.log(`پشتیبان ساخته شد: ${result.file} (${kb} کیلوبایت)؛ ${result.removed} فایل قدیمی‌تر از ${result.retentionDays} روز پاک شد.`);
    })
    .catch((err) => {
      console.error(`پشتیبان‌گیری ناموفق بود: ${err.message}`);
      process.exit(1);
    });
}
