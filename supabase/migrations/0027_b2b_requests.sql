-- ============================================================================
-- ۰۰۲۷ — درخواست‌های عمده‌فروشی (B2B) نانوایی‌های کاشمر
-- هر ردیف یک درخواست عمده‌فروشی برای یک نانوایی از فهرست data/bakeries.json
-- است: نام و کسب‌وکار خریدار، تلفن، نانوایی، اقلام (نام، نوع نان، تعداد و
-- قیمت عمده)، روش تحویل (حضوری یا پیک) و تاریخ تحویل. کد پیگیری یکتا به
-- خریدار داده می‌شود و وضعیت ردیف برای پیگیری در پنل مدیریت نگه داشته می‌شود.
-- ============================================================================

create table if not exists b2b_requests (
  id uuid primary key default gen_random_uuid(),
  tracking_code varchar(20) not null unique,
  bakery_slug varchar(64) not null,
  bakery_name varchar(150) not null,
  contact_name varchar(120) not null,
  business_name varchar(160) not null,
  phone varchar(20) not null,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  delivery_date date not null,
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'ready', 'delivered', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table b2b_requests enable row level security;

drop trigger if exists trg_b2b_requests_updated on b2b_requests;
create trigger trg_b2b_requests_updated
  before update on b2b_requests
  for each row execute function set_updated_at();

create index if not exists idx_b2b_requests_bakery
  on b2b_requests(bakery_slug, created_at desc);
create index if not exists idx_b2b_requests_created
  on b2b_requests(created_at desc);
create index if not exists idx_b2b_requests_phone
  on b2b_requests(phone);
