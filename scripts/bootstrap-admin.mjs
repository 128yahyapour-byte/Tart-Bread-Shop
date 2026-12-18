import postgres from "postgres";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

function loadEnvFile(filePath) {
  let contents;
  try {
    contents = readFileSync(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;

    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

async function main() {
  const envFile = process.env.TART_BREAD_ENV_FILE || ".env.local";
  loadEnvFile(envFile);

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(`متغیر DATABASE_URL در ${envFile} پیدا نشد؛ رشتهٔ اتصال Postgres سرور را بگذارید.`);
  }

  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  let existingAdmins;
  try {
    existingAdmins = await sql`select id from admin_users limit 1`;
  } catch (error) {
    await sql.end();
    throw new Error(`بررسی مدیران موجود ناموفق بود: ${error instanceof Error ? error.message : "خطای پایگاه‌داده"}`);
  }
  if (existingAdmins.length) {
    await sql.end();
    throw new Error("حداقل یک حساب مدیر وجود دارد؛ این اسکریپت فقط برای راه‌اندازی نخستین حساب است.");
  }

  const prompt = createInterface({ input: stdin, output: stdout });
  let phone;
  let fullName;
  try {
    phone = (await prompt.question("شمارهٔ موبایل مدیر ارشد (مثلاً ۰۹۳۵۸۴۲۴۴۰۲): ")).trim();
    fullName = (await prompt.question("نام مدیر ارشد: ")).trim();
  } finally {
    prompt.close();
  }

  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  const normalizedPhone = phone
    .replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)))
    .replace(/[\s-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
  if (!/^09\d{9}$/.test(normalizedPhone)) throw new Error("شمارهٔ موبایل معتبر وارد کنید؛ با ۰۹ شروع شود و ۱۱ رقم باشد.");
  if (fullName.length < 2) throw new Error("نام مدیر باید دست‌کم دو نویسه باشد.");

  const password = randomBytes(24).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await sql`insert into admin_users (phone, email, password_hash, full_name, role, is_active, must_change_password)
      values (${normalizedPhone}, ${`${normalizedPhone}@admin.nantart.ir`}, ${passwordHash}, ${fullName}, 'super_admin', true, true)`;
  } catch (error) {
    throw new Error(`ساخت حساب مدیر ناموفق بود: ${error instanceof Error ? error.message : "خطای پایگاه‌داده"}`);
  } finally {
    await sql.end();
  }

  console.log("\nحساب مدیر ارشد ساخته شد. ورود با شمارهٔ موبایل انجام می‌شود. رمز موقت را اکنون در محل امن نگه دارید؛ دوباره نمایش داده نمی‌شود:");
  console.log(password);
  console.log("در نخستین ورود، رمز جدید تعیین کنید.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "ساخت حساب مدیر ناموفق بود.");
  process.exitCode = 1;
});
