import postgres from "postgres";

/**
 * گزارش تعداد ردیف‌های هر جدول در Postgres سرور شخصی (Liara).
 * برای مقایسهٔ «پیش و پس» انتقال داده‌ها از Supabase استفاده می‌شود.
 */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("متغیر DATABASE_URL تنظیم نشده است؛ secret «LIARA_DATABASE_URL» را بررسی کنید.");
  process.exit(1);
}

const sql = postgres(databaseUrl, { max: 1, prepare: false, onnotice: () => undefined });

try {
  const tables = await sql`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name`;
  let total = 0;
  console.log("جدول | ردیف");
  console.log("-----|------");
  for (const { table_name: table } of tables) {
    const rows = await sql`select count(*)::int as count from ${sql(table)}`;
    const count = Number(rows[0].count);
    total += count;
    console.log(`${table} | ${count}`);
  }
  console.log(`\nجمع کل: ${total} ردیف در ${tables.length} جدول`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "شمارش جدول‌ها ناموفق بود.");
  process.exitCode = 1;
} finally {
  await sql.end();
}
