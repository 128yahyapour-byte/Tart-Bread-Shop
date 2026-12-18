-- ============================================================================
-- ۰۰۲۰ — خبرم کن وقتی نان موجود شد
-- هر مشتری برای هر محصول در هر روز تهران یک درخواست انتظار دارد. درخواست‌ها
-- با تغییر روز منقضی می‌شوند و notified_at جلوی اطلاع‌رسانی دوباره را می‌گیرد.
-- ============================================================================

create table if not exists product_wait_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  wait_date date not null default ((now() at time zone 'Asia/Tehran')::date),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (customer_id, product_id, wait_date)
);

alter table product_wait_requests enable row level security;

create index if not exists idx_product_wait_requests_pending
  on product_wait_requests(product_id, wait_date)
  where notified_at is null;

create index if not exists idx_product_wait_requests_customer_day
  on product_wait_requests(customer_id, wait_date);
