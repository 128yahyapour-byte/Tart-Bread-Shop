import postgres from "postgres";

/**
 * انتقال داده‌های پروژهٔ Supabase (theezqjgbssklisuqzoy) به Postgres سرور شخصی در Liara.
 *
 * حالت‌ها (متغیر TRANSFER_MODE):
 *   report — فقط شمارش ردیف‌های هر جدول در دو طرف (هیچ نوشتنی انجام نمی‌شود)
 *   copy   — جدول‌های مقصد خالی و همهٔ ردیف‌ها با همان شناسه‌ها و تاریخ‌ها نوشته می‌شوند،
 *            سپس شمارش پیش و پس هر جدول گزارش می‌شود.
 *
 * کلیدها فقط از secretهای گیت‌هاب می‌آیند: SUPABASE_SERVICE_ROLE_KEY و LIARA_DATABASE_URL.
 */

const supabaseUrl = (process.env.SUPABASE_URL || "https://theezqjgbssklisuqzoy.supabase.co").replace(/\/+$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.DATABASE_URL;
const mode = (process.env.TRANSFER_MODE || "report").toLowerCase();
const PAGE = 500;
const CHUNK = 200;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!serviceKey) fail("secret «SUPABASE_SERVICE_ROLE_KEY» تنظیم نشده است؛ کلید سرویس پروژهٔ Supabase را در Secrets مخزن بگذارید.");
if (!databaseUrl) fail("secret «LIARA_DATABASE_URL» تنظیم نشده است؛ رشتهٔ اتصال Postgres لیارا را در Secrets مخزن بگذارید.");
if (mode !== "report" && mode !== "copy") fail("حالت انتقال باید report یا copy باشد.");

const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };

async function supabaseTables() {
  const res = await fetch(`${supabaseUrl}/rest/v1/`, { headers });
  if (!res.ok) {
    fail(`خواندن فهرست جدول‌های Supabase ناموفق بود (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  const body = await res.json();
  return Object.keys(body.definitions ?? {});
}

async function supabaseCount(table) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${encodeURIComponent(table)}?select=*`, {
    headers: { ...headers, Prefer: "count=exact", Range: "0-0" }
  });
  if (res.status === 416) return 0;
  if (!res.ok) fail(`شمارش جدول ${table} در Supabase ناموفق بود (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const range = res.headers.get("content-range") || "";
  const total = Number(range.split("/")[1]);
  if (!Number.isFinite(total)) fail(`شمارش جدول ${table} در Supabase از هدر Content-Range خوانده نشد.`);
  return total;
}

async function supabaseRows(table, pk) {
  const rows = [];
  const order = pk.length ? `&order=${pk.map((column) => `${column}.asc`).join(",")}` : "";
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/${encodeURIComponent(table)}?select=*&limit=${PAGE}&offset=${offset}${order}`,
      { headers }
    );
    if (!res.ok) fail(`خواندن ردیف‌های ${table} از Supabase ناموفق بود (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

function ident(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function normalize(value, column) {
  if (value === null || value === undefined) return null;
  if (column.dataType === "jsonb" || column.dataType === "json") {
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  if (column.dataType === "ARRAY") return Array.isArray(value) ? value : null;
  return value;
}

const sql = postgres(databaseUrl, { max: 1, prepare: false, onnotice: () => undefined });

async function destinationSchema() {
  const columns = await sql`
    select table_name, column_name, data_type, is_generated
    from information_schema.columns
    where table_schema = 'public'
    order by table_name, ordinal_position`;
  const tables = new Map();
  for (const row of columns) {
    if (!tables.has(row.table_name)) tables.set(row.table_name, { columns: [], pk: [] });
    tables.get(row.table_name).columns.push({ name: row.column_name, dataType: row.data_type, isGenerated: row.is_generated === "ALWAYS" });
  }
  const keys = await sql`
    select c.relname as table_name, a.attname as column_name, array_position(i.indkey::int2[], a.attnum) as position
    from pg_index i
    join pg_class c on c.oid = i.indrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey)
    where i.indisprimary and n.nspname = 'public'
    order by c.relname, position`;
  for (const row of keys) {
    const table = tables.get(row.table_name);
    if (table) table.pk.push(row.column_name);
  }
  return tables;
}

async function destinationCount(table) {
  const rows = await sql`select count(*)::int as count from ${sql(table)}`;
  return Number(rows[0].count);
}

async function copyRows(tx, table, info, rows, replace) {
  if (!rows.length) return 0;
  const byName = new Map(info.columns.map((column) => [column.name, column]));
  const usable = info.columns
    .filter((column) => !column.isGenerated && rows.some((row) => column.name in row))
    .map((column) => column.name);
  if (!usable.length) return 0;

  const conflictColumns = info.pk.filter((column) => usable.includes(column));
  let total = 0;

  for (let start = 0; start < rows.length; start += CHUNK) {
    const chunk = rows.slice(start, start + CHUNK);
    const params = [];
    const tuples = chunk.map((row) => {
      const placeholders = usable.map((name) => {
        params.push(normalize(row[name], byName.get(name)));
        return `$${params.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });

    let conflict = "";
    if (!replace && conflictColumns.length) {
      const updates = usable.filter((name) => !conflictColumns.includes(name));
      conflict = updates.length
        ? ` on conflict (${conflictColumns.map(ident).join(", ")}) do update set ${updates
            .map((name) => `${ident(name)} = excluded.${ident(name)}`)
            .join(", ")}`
        : ` on conflict (${conflictColumns.map(ident).join(", ")}) do nothing`;
    }

    const statement = `insert into ${ident(table)} (${usable.map(ident).join(", ")}) values ${tuples.join(", ")}${conflict}`;
    await tx.unsafe(statement, params);
    total += chunk.length;
  }
  return total;
}

async function main() {
  console.log(`حالت انتقال: ${mode} — منبع: ${supabaseUrl}`);
  const sourceTables = await supabaseTables();
  const destination = await destinationSchema();
  const destinationTables = [...destination.keys()];

  const common = sourceTables.filter((table) => destination.has(table)).sort();
  const onlySource = sourceTables.filter((table) => !destination.has(table)).sort();
  const onlyDestination = destinationTables.filter((table) => !sourceTables.includes(table)).sort();

  const before = new Map();
  for (const table of common) before.set(table, { source: await supabaseCount(table), destination: await destinationCount(table) });

  if (onlySource.length) console.log(`جدول‌های فقط در سواب (رد شد): ${onlySource.join(", ")}`);
  if (onlyDestination.length) console.log(`جدول‌های فقط در مقصد (دست‌نخورده): ${onlyDestination.join(", ")}`);

  if (mode === "copy") {
    const core = ["categories", "products", "settings"].reduce((sum, table) => sum + (before.get(table)?.source ?? 0), 0);
    if (core === 0) {
      fail("در سواب هیچ ردیفی در جدول‌های اصلی (categories, products, settings) نیست؛ برای جلوگیری از خالی شدن مقصد، انتقال انجام نشد.");
    }
    await sql.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role = replica");
      await tx.unsafe(`truncate table ${common.map(ident).join(", ")} restart identity cascade`);
      for (const table of common) {
        const info = destination.get(table);
        const rows = await supabaseRows(table, info.pk);
        const written = await copyRows(tx, table, info, rows, true);
        const expected = before.get(table).source;
        if (written !== expected) throw new Error(`تعداد ردیف‌های نوشته‌شدهٔ ${table} (${written}) با سواب (${expected}) یکی نیست.`);
        console.log(`نوشته شد: ${table} — ${written} ردیف`);
      }
    });
  }

  const after = new Map();
  for (const table of common) after.set(table, await destinationCount(table));

  console.log("\nجدول | ردیف سواب | مقصد پیش | مقصد پس | وضعیت");
  console.log("-----|-----------|----------|---------|------");
  let mismatch = 0;
  for (const table of common) {
    const source = before.get(table).source;
    const destinationBefore = before.get(table).destination;
    const destinationAfter = after.get(table);
    const ok = mode === "copy" ? destinationAfter === source : destinationBefore === source;
    if (mode === "copy" && !ok) mismatch += 1;
    console.log(`${table} | ${source} | ${destinationBefore} | ${destinationAfter} | ${ok ? "یکسان" : "ناهمسان"}`);
  }

  const totalSource = common.reduce((sum, table) => sum + before.get(table).source, 0);
  const totalAfter = common.reduce((sum, table) => sum + after.get(table), 0);
  console.log(`\nجمع کل: سواب ${totalSource} ردیف، مقصد ${totalAfter} ردیف`);

  if (mode === "copy" && mismatch > 0) fail(`${mismatch} جدول شمارش یکسان ندارند؛ انتقال کامل نشد.`);
  if (mode === "report") console.log("این اجرا فقط گزارش بود؛ برای انتقال، حالت copy را اجرا کنید.");
  if (mode === "copy") console.log("انتقال کامل شد؛ شمارش همهٔ جدول‌ها با سواب یکسان است.");
}

try {
  await main();
} catch (error) {
  fail(error instanceof Error ? error.message : "انتقال داده‌ها ناموفق بود.");
} finally {
  await sql.end();
}
