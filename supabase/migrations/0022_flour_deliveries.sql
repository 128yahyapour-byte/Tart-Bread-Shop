-- ============================================================================
-- ۰۰۲۲ — دفتر تحویل آرد
-- هر ردیف یک تحویل آرد برای یک روز تهران است: نام تأمین‌کننده، تعداد کیسه،
-- وزن هر کیسه (کیلوگرم)، وزن کل، شمارهٔ لات و یادداشت اختیاری. وزن کل در زمان
-- ثبت از حاصل‌ضرب تعداد کیسه در وزن هر کیسه نگه داشته می‌شود.
-- ============================================================================

create table if not exists flour_deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_date date not null,
  supplier_name varchar(255) not null,
  sack_count integer not null check (sack_count between 1 and 100000),
  weight_per_sack numeric(10, 2) not null check (weight_per_sack > 0),
  total_weight numeric(12, 2) not null check (total_weight > 0),
  lot_number varchar(100) not null,
  note text,
  recorded_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table flour_deliveries enable row level security;

create index if not exists idx_flour_deliveries_date
  on flour_deliveries(delivery_date, created_at desc);
create index if not exists idx_flour_deliveries_supplier
  on flour_deliveries(supplier_name);
