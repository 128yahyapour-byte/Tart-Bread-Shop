-- ============================================================================
-- ۰۰۲۱ — ثبت روزانهٔ ضایعات نان
-- هر ردیف یک ضایعهٔ ثبت‌شده برای یک روز تهران، محصول فعال، تعداد صحیح و دلیل
-- مشخص است؛ قیمت واحد در زمان ثبت نگه داشته می‌شود تا برآورد تومانی همان روز
-- با تغییر قیمت محصول بعداً جابه‌جا نشود.
-- ============================================================================

create table if not exists bread_waste_entries (
  id uuid primary key default gen_random_uuid(),
  waste_date date not null,
  product_id uuid not null references products(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 100000),
  reason text not null check (reason in ('سوخته', 'خمیر', 'بیات', 'مرجوعی', 'شکسته')),
  note text,
  unit_price bigint not null default 0 check (unit_price >= 0),
  recorded_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table bread_waste_entries enable row level security;

create index if not exists idx_bread_waste_entries_date
  on bread_waste_entries(waste_date, created_at desc);
create index if not exists idx_bread_waste_entries_product
  on bread_waste_entries(product_id);
