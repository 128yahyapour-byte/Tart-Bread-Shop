-- ============================================================================
-- ۰۰۴۴ — آخرین استفادهٔ نشست‌ها برای صفحهٔ امنیت حساب مشتری
-- هر بار که نشست خوانده می‌شود (حداکثر هر دقیقه یک‌بار) زمان آخرین استفاده
-- به‌روز می‌شود تا فهرست دستگاه‌های فعال در /account/security تاریخ درست
-- نشان دهد. ستون created_at همیشه بوده و برای ردیف‌های قدیمی مقدار آن می‌نشیند.
-- ============================================================================

alter table sessions
  add column if not exists last_used_at timestamptz default now();

update sessions
  set last_used_at = coalesce(last_used_at, created_at, now())
  where last_used_at is null;

create index if not exists idx_sessions_active_user
  on sessions(user_type, user_id, expires_at)
  where revoked_at is null;
