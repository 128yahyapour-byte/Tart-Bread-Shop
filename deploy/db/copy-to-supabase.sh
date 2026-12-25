#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# مجتمع نان تارت — انتقال کامل پایگاه‌داده از Postgres لیارا به پروژهٔ Supabase
#
# استفاده:
#   SOURCE_URL="postgres://…" TARGET_URL="postgres://…" MODE=report \
#     bash deploy/db/copy-to-supabase.sh
#
# حالت report: فقط شمارش ردیف‌های هر جدول را در دو طرف مقایسه می‌کند؛ چیزی نمی‌نویسد.
# حالت copy:   اسکیمای public مقصد را از نو می‌سازد، dump کامل منبع را بازیابی می‌کند و
#              سپس شمارش هر جدول را دوباره مقایسه می‌کند.
#
# رشته‌های اتصال فقط از secretهای گیت‌هاب می‌آیند: LIARA_DATABASE_URL و SUPABASE_DB_URL.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

: "${SOURCE_URL:?متغیر SOURCE_URL (رشتهٔ اتصال Postgres لیارا) تنظیم نشده است.}"
: "${TARGET_URL:?متغیر TARGET_URL (رشتهٔ اتصال Postgres پروژهٔ Supabase) تنظیم نشده است.}"
MODE="${MODE:-report}"
DUMP_FILE="${DUMP_FILE:-/tmp/liara-public.sql}"

case "$MODE" in
  report|copy) ;;
  *)
    echo "حالت انتقال باید report یا copy باشد (مقدار کنونی: «$MODE»)." >&2
    exit 1
    ;;
esac

run_psql() {
  local url="$1"; shift
  psql "$url" -v ON_ERROR_STOP=1 -q "$@"
}

table_names() {
  run_psql "$1" -tA -c "select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name"
}

row_count() {
  run_psql "$1" -tA -c "select count(*) from public.\"$2\""
}

MISMATCHED=0
SOURCE_TOTAL=0
TARGET_TOTAL=0

compare_counts() {
  local name source_count target_count status
  MISMATCHED=0
  SOURCE_TOTAL=0
  TARGET_TOTAL=0
  echo "جدول | لیارا | Supabase | وضعیت"
  echo "------|-------|----------|--------"
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    source_count="$(row_count "$SOURCE_URL" "$name")"
    if target_count="$(row_count "$TARGET_URL" "$name" 2>/dev/null)"; then
      :
    else
      target_count="-"
    fi
    SOURCE_TOTAL=$((SOURCE_TOTAL + source_count))
    if [ "$target_count" = "$source_count" ]; then
      status="یکسان"
      TARGET_TOTAL=$((TARGET_TOTAL + target_count))
    else
      status="ناهمسان"
      MISMATCHED=$((MISMATCHED + 1))
      if [ "$target_count" != "-" ]; then
        TARGET_TOTAL=$((TARGET_TOTAL + target_count))
      fi
    fi
    echo "$name | $source_count | $target_count | $status"
  done < <(table_names "$SOURCE_URL")
  echo "------|-------|----------|--------"
  echo "جمع: لیارا $SOURCE_TOTAL ردیف، Supabase $TARGET_TOTAL ردیف، $MISMATCHED جدول ناهمسان"
}

if [ "$MODE" = "copy" ]; then
  echo "۱/۳ — آماده‌سازی اسکیمای public در Supabase"
  run_psql "$TARGET_URL" <<'SQL'
drop schema if exists public cascade;
create schema public;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL

  echo "۲/۳ — گرفتن dump کامل از Postgres لیارا"
  pg_dump "$SOURCE_URL" --no-owner --no-privileges --schema=public --file="$DUMP_FILE"
  # در Supabase افزونه‌ها در schema «extensions» نصب‌اند و schema «public» از قبل وجود دارد؛
  # پس CREATE SCHEMA/CREATE EXTENSION فایل dump حذف می‌شود تا بازیابی خطا ندهد.
  grep -v -E '^(CREATE SCHEMA public;|CREATE EXTENSION )' "$DUMP_FILE" > "${DUMP_FILE}.restore"

  echo "۳/۳ — بازیابی در Supabase"
  run_psql "$TARGET_URL" -f "${DUMP_FILE}.restore"
fi

compare_counts

if [ "$MODE" = "copy" ] && [ "$MISMATCHED" -gt 0 ]; then
  echo "انتقال کامل نشد: $MISMATCHED جدول شمارش یکسان ندارند." >&2
  exit 1
fi

if [ "$MODE" = "report" ]; then
  echo "این اجرا فقط گزارش بود؛ برای انتقال، حالت copy را اجرا کنید."
fi
