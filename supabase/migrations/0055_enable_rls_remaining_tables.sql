-- ============================================================================
-- ۰۰۵۵ — روشن‌کردن Row-Level Security روی جدول‌هایی که از قلم افتاده بودند
-- هشدار امنیتی Supabase: sms_inbox، sms_optouts، courier_cash_handovers، pos_shifts
-- و schema_migrations بدون RLS بودند و با کلید anon برای همه باز بودند.
-- برنامه دیگر از کلاینت Supabase استفاده نمی‌کند و همهٔ خواندن/نوشتن‌ها از
-- اتصال مستقیم سرور (نقش مالک با bypassrls) است؛ پس روشن‌کردن RLS بدون
-- سیاست، دسترسی anon/authenticated را می‌بندد و به مسیرهای سرور کاری ندارد.
-- ============================================================================

alter table public.sms_inbox enable row level security;
alter table public.sms_optouts enable row level security;
alter table public.courier_cash_handovers enable row level security;
alter table public.pos_shifts enable row level security;
alter table public.schema_migrations enable row level security;
