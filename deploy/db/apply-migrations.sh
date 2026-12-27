#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# مجتمع نان تارت — اعمال migrationهای پایگاه‌دادهٔ موجود روی Postgres (Liara)
# استفاده:  DATABASE_URL="postgres://…" bash deploy/db/apply-migrations.sh
# هر migration فقط یک‌بار اعمال می‌شود (جدول schema_migrations ردیابی می‌کند) و
# روی همان پایگاه‌دادهٔ Supabase هم بی‌خطر است چون فایل‌ها idempotent و
# storage-aware هستند. رشتهٔ اتصال فقط از secret گیت‌هابِ LIARA_DATABASE_URL می‌آید.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

: "${DATABASE_URL:?متغیر DATABASE_URL تنظیم نشده است. رشتهٔ اتصال Postgres لیارا را بدهید.}"

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MIGRATIONS_DIR="$REPO_ROOT/supabase/migrations"

run_sql() {
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q "$@"
}

# گاهی پورت عمومی پایگاه‌داده در لحظهٔ اجرای workflow تازه بالا آمده یا موقتاً
# در دسترس نیست؛ پیش از اعمال migration چند بار اتصال را با فاصله امتحان می‌کنیم.
connected=0
for attempt in 1 2 3 4 5 6; do
  if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "select 1;" >/dev/null 2>&1; then
    connected=1
    break
  fi
  echo "تلاش $attempt برای اتصال به پایگاه‌داده ناموفق بود؛ ۵ ثانیه صبر می‌کنیم…"
  sleep 5
done
if [ "$connected" != "1" ]; then
  echo "اتصال به پایگاه‌داده برقرار نشد؛ رشتهٔ اتصال و وضعیت پورت عمومی پایگاه‌داده در لیارا را بررسی کنید."
  exit 1
fi

run_sql -c "create table if not exists public.schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);"

# ─── نقش‌های سازگار با Supabase ───
# migrationها در GRANT/REVOKE به نقش‌های anon/authenticated/service_role ارجاع
# می‌دهند (در Supabase همیشه موجودند). روی Postgres سادهٔ Liara همین‌جا ساخته
# می‌شوند تا اسکریپت‌ها بدون تغییر اجرا شوند؛ NOLOGIN هستند و هیچ دسترسی
# ورودی نمی‌دهند.
run_sql <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
end
$$;
SQL

cd "$MIGRATIONS_DIR"
applied=0
skipped=0
for f in [0-9][0-9][0-9][0-9]_*.sql; do
  if [ "$(run_sql -tAc "select count(*) from public.schema_migrations where name = '$f'")" = "1" ]; then
    echo "↷ رد شد (قبلاً اعمال شده): $f"
    skipped=$((skipped + 1))
  else
    echo "→ اعمال می‌شود: $f"
    run_sql -f "$f"
    run_sql -c "insert into public.schema_migrations (name) values ('$f');"
    applied=$((applied + 1))
  fi
done

echo "تمام شد: $applied اعمال شد، $skipped از قبل بود."
