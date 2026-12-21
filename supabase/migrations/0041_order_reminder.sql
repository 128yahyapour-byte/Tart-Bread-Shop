-- ============================================================================
-- ۰۰۴۱ — یادآوری سفارش‌های فردا
-- زمان‌بند یا مدیر با دکمهٔ «یادآوری سفارش‌های فردا» برای سفارش‌های فردای
-- تهران یادآوری می‌فرستد؛ این ستون تضمین می‌کند هر سفارش فقط یک‌بار یادآوری بگیرد.
-- ============================================================================

alter table orders
  add column if not exists reminder_sent_at timestamptz;

create index if not exists idx_orders_reminder_pending
  on orders(delivery_date)
  where reminder_sent_at is null and status not in ('cancelled', 'returned');
