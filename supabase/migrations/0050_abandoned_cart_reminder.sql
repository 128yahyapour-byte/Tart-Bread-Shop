-- ============================================================================
-- ۰۰۵۰ — یادآوری سبد رهاشده
-- هر مشتری عضو که سبد ذخیره‌شده دارد و شش ساعت (قابل تنظیم) از آخرین سفارشش
-- گذشته، یک‌بار یادآوری می‌گیرد. هر سبد تا محتوایش عوض نشود فقط یک‌بار
-- یادآوری می‌شود: نشانهٔ «آخرین سبدی که برایش یادآوری رفت» همین‌جا ثبت است؛
-- اگر محتوای سبد عوض شود (هش اقلام فرق کند)، یادآوری تازه در می‌آید.
-- ============================================================================

create table if not exists abandoned_cart_reminders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references customers(id) on delete cascade,
  items_hash text not null,
  item_count integer not null check (item_count >= 1),
  reminded_at timestamptz not null default now()
);

create index if not exists idx_abandoned_cart_reminders_reminded_at
  on abandoned_cart_reminders(reminded_at desc);

alter table abandoned_cart_reminders enable row level security;

-- آستانهٔ ساعت (پیش‌فرض ۶) در تنظیمات قابل ویرایش است:
-- کلید cart_reminder با مقدار JSON {"hours":6} در /admin/settings.
insert into settings (key, value, group_name, description)
values (
  'cart_reminder',
  '{"hours":6}'::jsonb,
  'general',
  'یادآوری سبد رهاشده: چند ساعت بدون سفارش تا فرستادن یادآوری (۱ تا ۷۲)'
)
on conflict (key) do nothing;
