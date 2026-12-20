-- ============================================================================
-- ۰۰۳۶ — اشتراک اعلان فشاری وب (Web Push)
-- هر ردیف یک اشتراک مرورگر (دستگاه) برای یک مشتری است: endpoint سرویس
-- فشاری، کلیدهای p256dh و auth برای رمزگذاری payload و user-agent برای
-- نمایش نام دستگاه در فهرست دستگاه‌های فعال حساب مشتری.
-- ============================================================================

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  endpoint varchar(1024) not null unique,
  p256dh varchar(255) not null,
  auth varchar(255) not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

drop trigger if exists trg_push_subscriptions_updated on push_subscriptions;
create trigger trg_push_subscriptions_updated
  before update on push_subscriptions
  for each row execute function set_updated_at();

create index if not exists idx_push_subscriptions_customer
  on push_subscriptions(customer_id, created_at desc);
