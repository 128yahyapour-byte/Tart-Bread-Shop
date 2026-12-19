-- ============================================================================
-- ۰۰۳۵ — مرکز عمده‌فروشی در پنل مدیریت
-- وضعیت پرداخت سفارش‌های عمده (b2b_orders) برای نمایش پرداخت‌ها و ماندهٔ
-- پرداخت‌نشده در مرکز فرماندهی B2B و گزارش‌های مدیریت.
-- ============================================================================

alter table b2b_orders
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_method text,
  add column if not exists paid_at timestamptz;

alter table b2b_orders drop constraint if exists b2b_orders_payment_status_check;
alter table b2b_orders add constraint b2b_orders_payment_status_check
  check (payment_status in ('unpaid', 'partial', 'paid', 'failed'));

create index if not exists idx_b2b_orders_payment
  on b2b_orders(payment_status, created_at desc);
