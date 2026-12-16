-- ============================================================================
-- NAN TART — باکت ذخیره‌سازی عمومی «media» برای تصاویر محصولات
-- بارگذاری فقط از مسیر API پنل با کلید سرویس (اعتبارسنجی نوع/حجم در کد).
-- ============================================================================
-- باکت فقط در محیط Supabase ساخته می‌شود؛ روی Postgres ساده (Liara) فایل‌ها روی دیسک می‌روند.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public)
    values ('media', 'media', true)
    on conflict (id) do nothing;
  end if;
end $$;
