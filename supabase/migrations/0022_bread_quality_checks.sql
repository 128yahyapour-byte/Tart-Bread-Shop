-- ============================================================================
-- ۰۰۲۲ — کنترل کیفیت روزانهٔ نان
-- برای هر محصول فعال در هر روز تهران حداکثر یک کنترل کیفیت ثبت می‌شود؛
-- چهار امتیاز پخت و رنگ، نمک، بافت و وزن هر کدام از ۱ تا ۵ و یادداشت اختیاری.
-- ============================================================================

create table if not exists bread_quality_checks (
  id uuid primary key default gen_random_uuid(),
  check_date date not null,
  product_id uuid not null references products(id) on delete restrict,
  bake_score smallint not null check (bake_score between 1 and 5),
  salt_score smallint not null check (salt_score between 1 and 5),
  texture_score smallint not null check (texture_score between 1 and 5),
  weight_score smallint not null check (weight_score between 1 and 5),
  note text,
  recorded_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bread_quality_checks_day_product_key unique (check_date, product_id)
);

alter table bread_quality_checks enable row level security;

create index if not exists idx_bread_quality_checks_date
  on bread_quality_checks(check_date, created_at desc);
create index if not exists idx_bread_quality_checks_product
  on bread_quality_checks(product_id);
