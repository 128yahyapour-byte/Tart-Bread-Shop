#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# مجتمع نان تارت — اعمال migrationهای ۰۰۰۱ تا ۰۰۱۱ روی Postgres سرور شخصی (Liara)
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

run_sql -c "create table if not exists public.schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);"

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
