import postgres from "postgres";
import bcrypt from "bcryptjs";

/**
 * ساخت نخستین حساب مدیر ارشد روی Postgres سرور شخصی در محیط CI (GitHub Actions).
 * - اگر هیچ مدیری نباشد، حساب با شمارهٔ موبایل ساخته می‌شود (ورود با شمارهٔ موبایل است).
 * - اگر مدیر ساخته‌شده شمارهٔ موبایل نداشته باشد (اجرای قبلی)، شماره و رمز
 *   تازه برایش گذاشته می‌شود.
 * ورود پیش‌فرض: شمارهٔ ۰۹۳۵۸۴۲۴۴۰۲ / رمز 1234 (با ADMIN_PHONE و ADMIN_PASSWORD قابل تغییر).
 */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("متغیر DATABASE_URL تنظیم نشده است.");

function normalizePhone(input) {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  return String(input ?? "")
    .replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)))
    .replace(/[\s-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

const phone = normalizePhone(process.env.ADMIN_PHONE || "09358424402");
if (!/^09\d{9}$/.test(phone)) throw new Error("شمارهٔ موبایل مدیر معتبر نیست؛ با ۰۹ شروع شود و ۱۱ رقم باشد.");
const fullName = (process.env.ADMIN_NAME || "حسین یحیی پور").trim();
const password = (process.env.ADMIN_PASSWORD || "1234").trim();
const placeholderEmail = phone + "@admin.nantart.ir";

const sql = postgres(databaseUrl, { max: 1, prepare: false });

try {
  const existing = await sql`select id, phone from admin_users order by created_at asc limit 1`;
  if (!existing.length) {
    const passwordHash = await bcrypt.hash(password, 12);
    await sql`insert into admin_users (phone, email, password_hash, full_name, role, is_active, must_change_password)
      values (${phone}, ${placeholderEmail}, ${passwordHash}, ${fullName}, 'super_admin', true, false)`;
    console.log("ADMIN_PHONE=" + phone);
    console.log("ADMIN_PASSWORD=" + password);
    console.log("ورود مدیر با شمارهٔ موبایل انجام می‌شود.");
  } else if (!existing[0].phone) {
    const passwordHash = await bcrypt.hash(password, 12);
    await sql`update admin_users
      set phone = ${phone}, email = coalesce(email, ${placeholderEmail}), password_hash = ${passwordHash}, full_name = ${fullName}, must_change_password = false
      where id = ${existing[0].id}`;
    console.log("ADMIN_PHONE=" + phone);
    console.log("ADMIN_PASSWORD=" + password);
    console.log("شمارهٔ موبایل مدیر خالی بود و اکنون تنظیم شد.");
  } else {
    console.log("مدیر موجود است (" + existing[0].phone + ")؛ تغییری انجام نشد.");
  }
} finally {
  await sql.end();
}
