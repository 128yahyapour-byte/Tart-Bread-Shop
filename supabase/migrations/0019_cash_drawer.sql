-- ============================================================================
-- ۰۰۱۹ — صندوق روز و بستن حساب پایان روز
-- دریافت نقد سفارش‌های پرداخت در محل، تحویل سفارش به پیک و یک ردیف بسته‌شدن
-- برای هر روز تهران. هر روز فقط یک بار بسته می‌شود و مدیر ارشد می‌تواند آن را
-- با یادداشت بازگشایی کند.
-- ============================================================================

alter table orders
  add column if not exists cash_received_at timestamptz,
  add column if not exists cash_received_by uuid references admin_users(id),
  add column if not exists courier_handover_at timestamptz,
  add column if not exists courier_handover_by uuid references admin_users(id);

create table if not exists daily_cash_closes (
  id uuid primary key default gen_random_uuid(),
  close_date date not null unique,
  counted_cash bigint not null check (counted_cash >= 0),
  expected_cash bigint not null check (expected_cash >= 0),
  difference bigint not null,
  note text,
  closed_by uuid references admin_users(id),
  closed_at timestamptz not null default now(),
  reopened_by uuid references admin_users(id),
  reopened_at timestamptz,
  reopen_note text,
  constraint daily_cash_closes_difference_check
    check (difference = counted_cash - expected_cash)
);

alter table daily_cash_closes enable row level security;

create index if not exists idx_daily_cash_closes_reopened
  on daily_cash_closes(close_date) where reopened_at is null;
