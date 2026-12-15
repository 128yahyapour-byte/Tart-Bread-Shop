-- ============================================================================
-- NAN TART — init schema (Phase 1)
-- All tables from the master spec, with indexes and Row Level Security.
-- Auth model (deviation note): customers and admins authenticate against our
-- own tables with server-side sessions (Iranian SMS OTP). Supabase Auth JWT is
-- therefore NOT used; every write goes through our API routes with the service
-- role key, and RLS below only opens anonymous READS of public content.
-- ============================================================================

create extension if not exists pgcrypto;

-- updated_at trigger ---------------------------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ============ ADMIN USERS ============
create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  email varchar(255) unique not null,
  phone varchar(20) unique,
  password_hash text not null,
  full_name varchar(255) not null,
  role varchar(20) not null check (role in ('super_admin','admin','staff','accountant')),
  avatar_url varchar(500),
  is_active boolean default true,
  must_change_password boolean default true,
  last_login_at timestamptz,
  failed_login_attempts int default 0,
  locked_until timestamptz,
  created_by uuid references admin_users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_admin_users_updated before update on admin_users
  for each row execute function set_updated_at();

-- ============ CUSTOMERS ============
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  phone varchar(20) unique not null,
  full_name varchar(255) not null,
  email varchar(255) unique,
  password_hash text,
  birthday date,
  gender varchar(10),
  notes text,
  is_vip boolean default false,
  is_blocked boolean default false,
  total_orders int default 0,
  total_spent bigint default 0,
  average_order_value bigint default 0,
  last_order_at timestamptz,
  preferred_channel varchar(20),
  marketing_optin boolean default false,
  phone_verified boolean default false,
  phone_verified_at timestamptz,
  registered_at timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_customers_updated before update on customers
  for each row execute function set_updated_at();

-- ============ CUSTOMER ADDRESSES ============
create table if not exists customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id) on delete cascade,
  title varchar(100),
  full_address text not null,
  city varchar(100) default 'کاشمر',
  latitude decimal(10,7),
  longitude decimal(10,7),
  recipient_name varchar(255),
  recipient_phone varchar(20),
  is_default boolean default false,
  created_at timestamptz default now()
);

-- ============ CATEGORIES ============
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name varchar(255) not null,
  slug varchar(255) unique not null,
  description text,
  image_url varchar(500),
  icon varchar(100),
  sort_order int default 0,
  is_active boolean default true,
  meta_title varchar(255),
  meta_description text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_categories_updated before update on categories
  for each row execute function set_updated_at();

-- ============ PRODUCTS ============
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete set null,
  name varchar(255) not null,
  name_en varchar(255),
  slug varchar(255) unique not null,
  short_description varchar(300),
  description text,
  weight_grams int,
  pieces_count int,
  price bigint not null,
  compare_price bigint,
  cost_price bigint,
  health_id varchar(100),
  is_active boolean default true,
  is_featured boolean default false,
  is_new boolean default false,
  is_popular boolean default false,
  is_available_today boolean default true,
  daily_stock int default 0,
  daily_stock_used int default 0,
  bake_time_minutes int,
  shelf_life_days int,
  storage_instructions text,
  ingredients text,
  allergens text,
  nutrition_facts jsonb,
  min_order_qty int default 1,
  max_order_qty int default 20,
  meta_title varchar(255),
  meta_description text,
  view_count int default 0,
  sold_count int default 0,
  rating_average decimal(3,2) default 0,
  rating_count int default 0,
  published_at timestamptz,
  created_by uuid references admin_users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_products_updated before update on products
  for each row execute function set_updated_at();
create index idx_products_active on products(is_active, is_featured);
create index idx_products_category on products(category_id);

-- ============ PRODUCT IMAGES ============
create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  url varchar(500) not null,
  alt_text varchar(255),
  width int,
  height int,
  sort_order int default 0,
  is_cover boolean default false,
  created_at timestamptz default now()
);
create index idx_product_images on product_images(product_id, sort_order);

-- ============ PRODUCT VARIANTS ============
create table if not exists product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  name varchar(255) not null,
  sku varchar(100),
  price bigint not null,
  compare_price bigint,
  weight_grams int,
  stock int default 0,
  is_active boolean default true,
  sort_order int default 0
);

-- ============ ORDERS ============
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number varchar(20) unique not null,
  customer_id uuid references customers(id),
  customer_name varchar(255) not null,
  customer_phone varchar(20) not null,
  customer_email varchar(255),
  delivery_address text,
  delivery_city varchar(100) default 'کاشمر',
  delivery_lat decimal(10,7),
  delivery_lng decimal(10,7),
  delivery_method varchar(20) not null check (delivery_method in ('pickup','courier')),
  delivery_time_slot varchar(100),
  delivery_date date,
  delivery_notes text,
  payment_method varchar(30) not null check (payment_method in ('online','cash_on_delivery','card_to_card')),
  payment_status varchar(20) not null default 'pending' check (payment_status in ('pending','paid','failed','refunded','partially_refunded')),
  payment_ref varchar(255),
  payment_gateway varchar(50),
  paid_at timestamptz,
  status varchar(20) not null default 'new' check (status in ('new','confirmed','baking','ready','out_for_delivery','delivered','cancelled','returned')),
  subtotal bigint not null,
  shipping_cost bigint default 0,
  tax_amount bigint default 0,
  discount_amount bigint default 0,
  discount_code varchar(50),
  total bigint not null,
  cost_total bigint,
  customer_notes text,
  admin_notes text,
  cancellation_reason text,
  cancelled_by uuid references admin_users(id),
  cancelled_at timestamptz,
  ip_address inet,
  user_agent text,
  source varchar(20) default 'web',
  delivery_person_id uuid,
  estimated_ready_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_orders_updated before update on orders
  for each row execute function set_updated_at();
create index idx_orders_status on orders(status);
create index idx_orders_customer on orders(customer_id);
create index idx_orders_created on orders(created_at desc);

-- ============ ORDER ITEMS ============
create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  product_id uuid references products(id),
  product_variant_id uuid references product_variants(id),
  product_name varchar(255) not null,
  product_slug varchar(255),
  product_image varchar(500),
  product_weight int,
  health_id varchar(100),
  unit_price bigint not null,
  unit_cost bigint,
  quantity int not null check (quantity > 0),
  line_total bigint not null,
  notes varchar(255)
);
create index idx_order_items_order on order_items(order_id);

-- ============ ORDER STATUS HISTORY ============
create table if not exists order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  from_status varchar(20),
  to_status varchar(20) not null,
  changed_by uuid references admin_users(id),
  note text,
  created_at timestamptz default now()
);
create index idx_status_history_order on order_status_history(order_id, created_at);

-- ============ DISCOUNT CODES ============
create table if not exists discount_codes (
  id uuid primary key default gen_random_uuid(),
  code varchar(50) unique not null,
  title varchar(255),
  description text,
  type varchar(20) not null check (type in ('percent','fixed')),
  value bigint not null,
  max_discount_amount bigint,
  min_order_amount bigint default 0,
  max_uses int,
  max_uses_per_customer int default 1,
  used_count int default 0,
  applies_to varchar(20) default 'all',
  applies_to_ids uuid[],
  first_order_only boolean default false,
  new_customers_only boolean default false,
  vip_only boolean default false,
  starts_at timestamptz default now(),
  expires_at timestamptz,
  is_active boolean default true,
  created_by uuid references admin_users(id),
  created_at timestamptz default now()
);

-- ============ DISCOUNT USAGE LOG ============
create table if not exists discount_usage (
  id uuid primary key default gen_random_uuid(),
  discount_id uuid references discount_codes(id) on delete cascade,
  order_id uuid references orders(id) on delete cascade,
  customer_id uuid references customers(id),
  discount_amount bigint not null,
  used_at timestamptz default now()
);

-- ============ BLOG POSTS ============
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  title varchar(500) not null,
  slug varchar(500) unique not null,
  excerpt varchar(500),
  content text,
  cover_image varchar(500),
  cover_image_alt varchar(255),
  category varchar(100),
  tags text[],
  author_id uuid references admin_users(id),
  status varchar(20) default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  view_count int default 0,
  reading_time_minutes int,
  meta_title varchar(255),
  meta_description text,
  meta_keywords text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger trg_blog_posts_updated before update on blog_posts
  for each row execute function set_updated_at();

-- ============ STATIC PAGES ============
create table if not exists static_pages (
  id uuid primary key default gen_random_uuid(),
  slug varchar(100) unique not null,
  title varchar(255) not null,
  content text,
  meta_title varchar(255),
  meta_description text,
  is_published boolean default true,
  updated_by uuid references admin_users(id),
  updated_at timestamptz default now()
);
create trigger trg_static_pages_updated before update on static_pages
  for each row execute function set_updated_at();

-- ============ FAQ ============
create table if not exists faqs (
  id uuid primary key default gen_random_uuid(),
  question varchar(500) not null,
  answer text not null,
  category varchar(100),
  sort_order int default 0,
  is_active boolean default true,
  view_count int default 0,
  created_at timestamptz default now()
);

-- ============ TESTIMONIALS ============
create table if not exists testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id),
  customer_name varchar(255) not null,
  customer_avatar varchar(500),
  rating int check (rating between 1 and 5),
  content text not null,
  status varchar(20) default 'pending' check (status in ('pending','approved','rejected')),
  is_featured boolean default false,
  sort_order int default 0,
  approved_by uuid references admin_users(id),
  approved_at timestamptz,
  created_at timestamptz default now()
);

-- ============ PRODUCT REVIEWS ============
create table if not exists product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  customer_id uuid references customers(id),
  order_id uuid references orders(id),
  rating int check (rating between 1 and 5),
  title varchar(255),
  content text,
  status varchar(20) default 'pending',
  is_verified_purchase boolean default false,
  helpful_count int default 0,
  admin_reply text,
  admin_replied_by uuid references admin_users(id),
  admin_replied_at timestamptz,
  created_at timestamptz default now()
);

-- ============ FAVORITES ============
create table if not exists favorites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  created_at timestamptz default now(),
  unique (customer_id, product_id)
);

-- ============ NOTIFICATIONS ============
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_type varchar(20) check (user_type in ('admin','customer')),
  user_id uuid not null,
  type varchar(50) not null,
  title varchar(255) not null,
  body text,
  link varchar(500),
  icon varchar(50),
  priority varchar(10) default 'normal' check (priority in ('low','normal','high','urgent')),
  is_read boolean default false,
  read_at timestamptz,
  created_at timestamptz default now()
);
create index idx_notifications_user on notifications(user_type, user_id, is_read);

-- ============ OTP ============
create table if not exists otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone varchar(20) not null,
  code varchar(10) not null,
  purpose varchar(30) not null,
  attempts int default 0,
  max_attempts int default 5,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz default now()
);
create index idx_otp_phone_purpose on otp_codes(phone, purpose);

-- ============ SESSIONS ============
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_type varchar(20),
  user_id uuid not null,
  token_hash varchar(255) not null,
  ip_address inet,
  user_agent text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz default now()
);
create index idx_sessions_token on sessions(token_hash);

-- ============ AUDIT LOG ============
create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references admin_users(id),
  action varchar(100) not null,
  entity_type varchar(50),
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz default now()
);
create index idx_audit_entity on audit_log(entity_type, entity_id);
create index idx_audit_admin on audit_log(admin_id, created_at desc);

-- ============ SETTINGS ============
create table if not exists settings (
  key varchar(100) primary key,
  value jsonb not null,
  group_name varchar(50),
  description text,
  updated_by uuid references admin_users(id),
  updated_at timestamptz default now()
);

-- ============ DELIVERY ZONES ============
create table if not exists delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name varchar(255) not null,
  polygon jsonb,
  base_cost bigint not null,
  per_km_cost bigint default 0,
  free_delivery_threshold bigint,
  estimated_minutes int,
  is_active boolean default true,
  sort_order int default 0
);

-- ============ DELIVERY PERSONS ============
create table if not exists delivery_persons (
  id uuid primary key default gen_random_uuid(),
  full_name varchar(255) not null,
  phone varchar(20) unique not null,
  vehicle varchar(50),
  is_active boolean default true,
  created_at timestamptz default now()
);

-- ============ SMS LOG ============
create table if not exists sms_log (
  id uuid primary key default gen_random_uuid(),
  phone varchar(20) not null,
  message text not null,
  template varchar(50),
  status varchar(20),
  provider varchar(50),
  provider_ref varchar(255),
  cost bigint,
  sent_at timestamptz default now()
);

-- ============================================================================
-- ROW LEVEL SECURITY — anonymous users only READ public content; every write
-- goes through API routes with the service role key (bypasses RLS).
-- ============================================================================
alter table categories        enable row level security;
alter table products          enable row level security;
alter table product_images    enable row level security;
alter table product_variants  enable row level security;
alter table blog_posts        enable row level security;
alter table static_pages      enable row level security;
alter table faqs              enable row level security;
alter table testimonials      enable row level security;
alter table settings          enable row level security;
alter table delivery_zones    enable row level security;

create policy "read categories"  on categories       for select using (is_active);
create policy "read products"    on products         for select using (is_active);
create policy "read images"      on product_images   for select using (true);
create policy "read variants"    on product_variants for select using (is_active);
create policy "read posts"       on blog_posts       for select using (status = 'published');
create policy "read pages"       on static_pages     for select using (is_published);
create policy "read faqs"        on faqs             for select using (is_active);
create policy "read testimonials" on testimonials    for select using (status = 'approved');
create policy "read settings"    on settings         for select using (true);
create policy "read zones"       on delivery_zones   for select using (is_active);
