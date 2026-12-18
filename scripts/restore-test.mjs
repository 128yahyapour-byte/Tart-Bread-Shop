// تست دوره‌ای بازیابی: تازه‌ترین پشتیبان روی یک پایگاه‌دادهٔ موقت بازیابی و بررسی می‌شود،
// سپس پایگاه‌دادهٔ موقت پاک می‌شود؛ پایگاه‌دادهٔ اصلی دست‌نخورده می‌ماند.
import { spawn } from "node:child_process";
import { createGunzip } from "node:zlib";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { backupDir, pgEnvFromUrl } from "./backup.mjs";

const TEST_DB = process.env.RESTORE_TEST_DB || "tart_restore_test";

/** تازه‌ترین فایل پشتیبان در پوشهٔ دیسک. */
export function latestBackup(dir = backupDir()) {
  let entries = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return null;
  }
  let best = null;
  for (const name of entries) {
    if (!/^tart-.*\.sql\.gz$/.test(name)) continue;
    const path = join(dir, name);
    try {
      const st = statSync(path);
      if (!st.isFile()) continue;
      if (!best || st.mtimeMs > best.mtimeMs) best = { path, name, mtimeMs: st.mtimeMs, size: st.size };
    } catch {
      /* بی‌اهمیت */
    }
  }
  return best;
}

function runPsql(args, env, { inputStream = null, inputText = null } = {}) {
  return new Promise((resolve, reject) => {
    const hasInput = Boolean(inputStream) || inputText !== null;
    const child = spawn("psql", args, { env, stdio: [hasInput ? "pipe" : "ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (err) => reject(new Error(`اجرای psql ناموفق بود: ${err.message}`)));
    child.on("close", (code) => resolve({ code, stdout, stderr }));

    if (inputText !== null) {
      child.stdin.end(inputText);
    } else if (inputStream) {
      inputStream.on("error", (err) => {
        try {
          child.kill("SIGTERM");
        } catch {
          /* بی‌اهمیت */
        }
        reject(err);
      });
      inputStream.pipe(child.stdin);
    }
  });
}

function tail(text) {
  return String(text || "").trim().split("\n").slice(-3).join(" | ");
}

/** تازه‌ترین پشتیبان را در پایگاه‌دادهٔ موقت بازیابی می‌کند و وجود جدول‌ها و ردیف‌ها را می‌سنجد. */
export async function runRestoreTest(filePath = null) {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (!databaseUrl) throw new Error("متغیر DATABASE_URL تنظیم نشده است.");

  const backup = filePath
    ? { path: filePath, name: relative(backupDir(), filePath) || filePath, size: statSync(filePath).size }
    : latestBackup();
  if (!backup) throw new Error(`هیچ فایل پشتیبانی در ${backupDir()} نیست؛ ابتدا یک پشتیبان بگیرید.`);

  const env = pgEnvFromUrl(databaseUrl);
  // برای ساخت و حذف پایگاه‌دادهٔ موقت به پایگاه‌دادهٔ مدیریتی وصل می‌شویم
  const adminEnv = { ...env, PGDATABASE: process.env.RESTORE_TEST_ADMIN_DB || "postgres" };

  const drop1 = await runPsql(
    ["-v", "ON_ERROR_STOP=1", "-q", "-c", `DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE);`],
    adminEnv
  );
  if (drop1.code !== 0) throw new Error(`پاک‌کردن پایگاه‌دادهٔ موقت قبلی ناموفق بود: ${tail(drop1.stderr)}`);

  const create = await runPsql(
    ["-v", "ON_ERROR_STOP=1", "-q", "-c", `CREATE DATABASE "${TEST_DB}";`],
    adminEnv
  );
  if (create.code !== 0) throw new Error(`ساخت پایگاه‌دادهٔ موقت ناموفق بود: ${tail(create.stderr)}`);

  try {
    const gunzip = createReadStream(backup.path).pipe(createGunzip());
    const restore = await runPsql(
      ["-d", TEST_DB, "-v", "ON_ERROR_STOP=1", "-q", "-f", "-"],
      env,
      { inputStream: gunzip }
    );
    if (restore.code !== 0) {
      throw new Error(`بازیابی پشتیبان ناموفق بود: ${tail(restore.stderr)}`);
    }

    const check = await runPsql(
      [
        "-d",
        TEST_DB,
        "-tA",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "SELECT COALESCE(to_regclass('public.products')::text, '-') || '|' || (SELECT count(*) FROM public.products) || '|' || (SELECT count(*) FROM public.admin_users) || '|' || (SELECT count(*) FROM public.orders);",
      ],
      env
    );
    if (check.code !== 0) {
      throw new Error(`بررسی جدول‌های بازیابی‌شده ناموفق بود: ${tail(check.stderr)}`);
    }
    const [table, products, admins, orders] = check.stdout.trim().split("|");
    if (table !== "products") throw new Error("جدول products در پایگاه‌دادهٔ بازیابی‌شده پیدا نشد.");

    const kb = Math.round(backup.size / 1024);
    return {
      backup: backup.path,
      testDb: TEST_DB,
      products: Number(products),
      adminUsers: Number(admins),
      orders: Number(orders),
      message: `تست بازیابی موفق بود: «${backup.name}» (${kb} کیلوبایت) در پایگاه‌دادهٔ موقت «${TEST_DB}» بازیابی شد؛ products=${products}، admin_users=${admins}، orders=${orders}.`,
    };
  } finally {
    try {
      await runPsql(
        ["-v", "ON_ERROR_STOP=1", "-q", "-c", `DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE);`],
        adminEnv
      );
    } catch {
      /* پاک‌کردن پایگاه‌دادهٔ موقت پس از تست، خطای تست را نمی‌پوشاند */
    }
  }
}

// اجرای مستقیم: node scripts/restore-test.mjs [مسیر فایل پشتیبان]
if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2] || null;
  runRestoreTest(file)
    .then((result) => console.log(result.message))
    .catch((err) => {
      console.error(`تست بازیابی ناموفق بود: ${err.message}`);
      process.exit(1);
    });
}
