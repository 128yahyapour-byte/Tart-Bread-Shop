-- ============================================================================
-- ۰۰۳۲ — حساب خریدار عمده و سبد B2B
-- خریدار عمده (کسب‌وکار) جدا از سفارش‌های عمومی است: ثبت‌نام با مشخصات کسب‌وکار
-- و ورود با شمارهٔ موبایل و کد پیامکی، سبد چندنانوایی، سفارش با کد پیگیری و
-- روند وضعیت. موجودی، ظرفیت و حداقل تعداد در تابع create_b2b_order یک‌جا و
-- اتمیک بررسی می‌شوند و رزرو سفارش‌های فعال همان روز محاسبه می‌شود.
-- ============================================================================

create table if not exists b2b_buyers (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references customers(id) on delete cascade,
  business_name varchar(160) not null,
  business_type varchar(80) not null,
  license_number varchar(60) not null,
  phone varchar(20) not null,
  address text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_at timestamptz,
  reviewed_by uuid references admin_users(id),
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table b2b_buyers enable row level security;

drop trigger if exists trg_b2b_buyers_updated on b2b_buyers;
create trigger trg_b2b_buyers_updated
  before update on b2b_buyers
  for each row execute function set_updated_at();

create index if not exists idx_b2b_buyers_status on b2b_buyers(status, created_at desc);
create index if not exists idx_b2b_buyers_phone on b2b_buyers(phone);

create table if not exists b2b_orders (
  id uuid primary key default gen_random_uuid(),
  tracking_code varchar(20) not null unique,
  buyer_id uuid not null references b2b_buyers(id) on delete restrict,
  customer_id uuid not null references customers(id) on delete restrict,
  business_name varchar(160) not null,
  contact_phone varchar(20) not null,
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  delivery_address text,
  delivery_date date not null default ((now() at time zone 'Asia/Tehran')::date),
  status text not null default 'new'
    check (status in ('new', 'accepted', 'preparing', 'ready', 'shipped', 'delivered', 'cancelled', 'rejected')),
  subtotal bigint not null check (subtotal >= 0),
  total bigint not null check (total >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table b2b_orders enable row level security;

drop trigger if exists trg_b2b_orders_updated on b2b_orders;
create trigger trg_b2b_orders_updated
  before update on b2b_orders
  for each row execute function set_updated_at();

create index if not exists idx_b2b_orders_customer on b2b_orders(customer_id, created_at desc);
create index if not exists idx_b2b_orders_buyer on b2b_orders(buyer_id, created_at desc);
create index if not exists idx_b2b_orders_day on b2b_orders(delivery_date, status);
create index if not exists idx_b2b_orders_status on b2b_orders(status, created_at desc);

create table if not exists b2b_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references b2b_orders(id) on delete cascade,
  bakery_slug varchar(64) not null,
  bakery_name varchar(150) not null,
  bread varchar(32) not null,
  product_name varchar(150) not null,
  quantity integer not null check (quantity >= 1),
  wholesale_price bigint not null check (wholesale_price >= 0),
  line_total bigint not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

alter table b2b_order_items enable row level security;

create index if not exists idx_b2b_order_items_order on b2b_order_items(order_id);
create index if not exists idx_b2b_order_items_lookup
  on b2b_order_items(bakery_slug, product_name);

create or replace function create_b2b_order(
  p_order jsonb,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer b2b_buyers%rowtype;
  v_order_id uuid;
  v_tracking_code text;
  v_attempt integer;
  v_delivery_method text;
  v_delivery_date date;
  v_item jsonb;
  v_qty integer;
  v_stock integer;
  v_capacity integer;
  v_price bigint;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_reserved integer;
  v_delivery_address text;
begin
  if p_order is null or p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'b2b:empty_cart';
  end if;

  v_delivery_method := coalesce(p_order->>'delivery_method', '');
  if v_delivery_method not in ('pickup', 'courier') then
    raise exception 'b2b:invalid_delivery';
  end if;
  if v_delivery_method = 'courier'
    and length(trim(coalesce(p_order->>'delivery_address', ''))) < 10 then
    raise exception 'b2b:address_required';
  end if;

  v_delivery_date := coalesce(
    nullif(p_order->>'delivery_date', '')::date,
    (now() at time zone 'Asia/Tehran')::date
  );
  if v_delivery_date < (now() at time zone 'Asia/Tehran')::date then
    raise exception 'b2b:invalid_date';
  end if;

  select * into v_buyer
    from b2b_buyers
    where id = nullif(p_order->>'buyer_id', '')::uuid
    for update;
  if not found then
    raise exception 'b2b:buyer_not_found';
  end if;
  if v_buyer.status <> 'approved' then
    raise exception 'b2b:buyer_not_approved';
  end if;
  if v_buyer.customer_id <> nullif(p_order->>'customer_id', '')::uuid then
    raise exception 'b2b:buyer_mismatch';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_items) as entry(value)
      group by (entry.value->>'bakery_slug'), (entry.value->>'product_name')
      having count(*) > 1
  ) then
    raise exception 'b2b:duplicate_items';
  end if;

  -- حداقل سفارش عمدهٔ هر نانوایی: مجموع تعداد همان نانوایی
  if exists (
    select 1
      from jsonb_array_elements(p_items) as entry(value)
      group by (entry.value->>'bakery_slug')
      having sum(coalesce((entry.value->>'quantity')::integer, 0))
        < greatest(1, coalesce(max((entry.value->>'bakery_min_order')::integer), 1))
  ) then
    raise exception 'b2b:min_order';
  end if;

  -- قفل به ترتیب پایدار تا سفارش‌های هم‌زمان یک محصول/روز پشت سر هم بررسی شوند.
  perform pg_advisory_xact_lock(hashtextextended(
    v_delivery_date::text || ':' || (entry.value->>'bakery_slug') || ':' || (entry.value->>'product_name'), 0
  ))
  from jsonb_array_elements(p_items) as entry(value)
  order by (entry.value->>'bakery_slug'), (entry.value->>'product_name');

  for v_item in
    select entry.value
      from jsonb_array_elements(p_items) as entry(value)
      order by (entry.value->>'bakery_slug'), (entry.value->>'product_name')
  loop
    if length(trim(coalesce(v_item->>'bakery_slug', ''))) < 2
      or length(trim(coalesce(v_item->>'bakery_name', ''))) < 2
      or length(trim(coalesce(v_item->>'product_name', ''))) < 2 then
      raise exception 'b2b:invalid_item';
    end if;

    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    v_stock := coalesce((v_item->>'stock')::integer, 0);
    v_capacity := coalesce((v_item->>'wholesale_capacity')::integer, 0);
    v_price := coalesce((v_item->>'wholesale_price')::bigint, 0);

    if v_price <= 0 then
      raise exception 'b2b:price_unavailable:%', v_item->>'product_name';
    end if;
    if v_qty < 1 or v_qty > 100000 then
      raise exception 'b2b:quantity_limit';
    end if;
    if v_stock <= 0 then
      raise exception 'b2b:stock_unavailable:%', v_item->>'product_name';
    end if;

    select coalesce(sum(item.quantity), 0)::integer into v_reserved
      from b2b_order_items as item
      join b2b_orders as ord on ord.id = item.order_id
      where item.bakery_slug = v_item->>'bakery_slug'
        and item.product_name = v_item->>'product_name'
        and ord.delivery_date = v_delivery_date
        and ord.status not in ('cancelled', 'rejected');

    if v_reserved + v_qty > v_stock then
      raise exception 'b2b:stock_exceeded:%', v_item->>'product_name';
    end if;
    if v_capacity > 0 and v_reserved + v_qty > v_capacity then
      raise exception 'b2b:capacity_exceeded:%', v_item->>'product_name';
    end if;

    v_line_total := v_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_delivery_address := null;
  if v_delivery_method = 'courier' then
    v_delivery_address := trim(coalesce(p_order->>'delivery_address', ''));
  end if;

  v_order_id := null;
  for v_attempt in 1..10 loop
    v_tracking_code := 'B2B-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into b2b_orders (
        tracking_code,
        buyer_id,
        customer_id,
        business_name,
        contact_phone,
        delivery_method,
        delivery_address,
        delivery_date,
        status,
        subtotal,
        total,
        notes
      ) values (
        v_tracking_code,
        v_buyer.id,
        v_buyer.customer_id,
        v_buyer.business_name,
        v_buyer.phone,
        v_delivery_method,
        v_delivery_address,
        v_delivery_date,
        'new',
        v_subtotal,
        v_subtotal,
        nullif(trim(coalesce(p_order->>'notes', '')), '')
      )
      returning id into v_order_id;
      exit;
    exception when unique_violation then
      v_order_id := null;
    end;
  end loop;
  if v_order_id is null then
    raise exception 'b2b:tracking_conflict';
  end if;

  for v_item in
    select entry.value from jsonb_array_elements(p_items) as entry(value)
  loop
    v_qty := (v_item->>'quantity')::integer;
    v_price := (v_item->>'wholesale_price')::bigint;
    insert into b2b_order_items (
      order_id,
      bakery_slug,
      bakery_name,
      bread,
      product_name,
      quantity,
      wholesale_price,
      line_total
    ) values (
      v_order_id,
      v_item->>'bakery_slug',
      v_item->>'bakery_name',
      v_item->>'bread',
      v_item->>'product_name',
      v_qty,
      v_price,
      v_price * v_qty
    );
  end loop;

  return jsonb_build_object(
    'ok', true,
    'orderId', v_order_id,
    'trackingCode', v_tracking_code,
    'status', 'new',
    'deliveryMethod', v_delivery_method,
    'deliveryDate', v_delivery_date,
    'subtotal', v_subtotal,
    'total', v_subtotal,
    'createdAt', now()
  );
end;
$$;

revoke all on function create_b2b_order(jsonb, jsonb) from public;
grant execute on function create_b2b_order(jsonb, jsonb) to service_role;
