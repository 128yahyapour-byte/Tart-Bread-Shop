import postgres from "postgres";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

/**
 * ساخت نخستین حساب مدیر ارشد روی Postgres سرور شخصی در محیط CI (GitHub Actions).
 * - اگر هیچ مدیری نباشد، حساب ساخته می‌شود.
 * - اگر مدیر ساخته‌شده ایمیل نداشته باشد (اجرای قبلی بدون ADMIN_EMAIL)، ایمیل و رمز
 *   موقت تازه برایش گذاشته می‌شود.
 * رمز موقت فقط یک‌بار در لاگ همین اجرا چاپ می‌شود و در نخستین ورود باید تغییر کند.
 */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("متغیر DATABASE_URL تنظیم نشده است.");

const email = (process.env.ADMIN_EMAIL || "128yahyapour@gmail.com").trim().toLowerCase();
const fullName = (process.env.ADMIN_NAME || "حسین یحیی پور").trim();

const sql = postgres(databaseUrl, { max: 1, prepare: false });

try {
  const existing = await sql`select id, email from admin_users order by created_at asc limit 1`;
  if (!existing.length) {
    const password = randomBytes(18).toString("base64url");
    const passwordHash = await bcrypt.hash(password, 12);
    await sql`insert into admin_users (email, password_hash, full_name, role, is_active, must_change_password)
      values (${email}, ${passwordHash}, ${fullName}, 'super_admin', true, true)`;
    console.log("ADMIN_EMAIL=" + email);
    console.log("ADMIN_TEMP_PASSWORD=" + password);
    console.log("در نخستین ورود، رمز جدید تعیین کنید.");
  } else if (!existing[0].email) {
    const password = randomBytes(18).toString("base64url");
    const passwordHash = await bcrypt.hash(password, 12);
    await sql`update admin_users
      set email = ${email}, password_hash = ${passwordHash}, full_name = ${fullName}, must_change_password = true
      where id = ${existing[0].id}`;
    console.log("ADMIN_EMAIL=" + email);
    console.log("ADMIN_TEMP_PASSWORD=" + password);
    console.log("ایمیل مدیر خالی بود و اکنون تنظیم شد؛ در نخستین ورود، رمز جدید تعیین کنید.");
  } else {
    console.log("مدیر موجود است (" + existing[0].email + ")؛ تغییری انجام نشد.");
  }
} finally {
  await sql.end();
}
