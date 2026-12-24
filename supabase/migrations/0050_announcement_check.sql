-- ============================================================================
-- ۰۰۵۰ — اطلاعیهٔ آزمایشی برای بررسی نوار اطلاعیه در فروشگاه
-- این ردیف فقط برای دیدن نوار روی سایت زنده است و در ۰۰۵۱ پاک می‌شود.
-- ============================================================================

insert into settings (key, value, group_name, description)
values (
  'announcement',
  '{"items":[{"id":"ann-check-1","text":"امروز تنور تا ساعت ۲۲ گرم است؛ سفارش‌ها تا پایان روز ثبت می‌شود.","type":"info","startsOn":"2026-12-24","endsOn":"2026-12-24","link":"/schedule"}]}'::jsonb,
  'general',
  'نوار اطلاعیهٔ فروشگاه'
)
on conflict (key) do update
  set value = excluded.value,
      group_name = excluded.group_name,
      updated_at = now();
