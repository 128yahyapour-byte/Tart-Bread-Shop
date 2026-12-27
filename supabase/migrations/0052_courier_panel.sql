-- ============================================================================
-- ۰۰۵۲ — پنل پیک موتوری
-- جدول delivery_persons از ابتدا در ۰۰۰۱ ساخته شده بود ولی استفاده نمی‌شد؛ از
-- این پس حساب پیک‌ها همان‌جا مدیریت می‌شود و هر سفارش با delivery_person_id به
-- یک پیک سپرده می‌شود. زمان سپردن، شروع ارسال و تحویل برای پیگیری ثبت می‌شود.
-- ============================================================================

alter table orders add column if not exists courier_assigned_at timestamptz;
alter table orders add column if not exists courier_picked_at timestamptz;
alter table orders add column if not exists courier_delivered_at timestamptz;
alter table orders add column if not exists courier_note text;

create index if not exists idx_orders_delivery_person on orders(delivery_person_id);
create index if not exists idx_delivery_persons_phone on delivery_persons(phone);
