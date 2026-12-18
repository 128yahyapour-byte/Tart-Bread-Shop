-- ============================================================================
-- ۰۰۳۴ — بازه‌های ارسال عمدهٔ کاشمر و رزرو اتمیک ظرفیت
-- پلکان قیمت و حداقل سفارش در data/bakeries.json است؛ این migration ظرفیت هر
-- بازهٔ ارسال را برای هر روز نگه می‌دارد و تأیید سفارش B2B و رزرو ظرفیت را در
-- یک تراکنش انجام می‌دهد. تابع confirm_b2b_order_with_window سفارش را با
-- create_b2b_order می‌سازد؛ اگر ظرفیت کافی نباشد یا بررسی موجودی/حداقل تعداد
-- رد شود، کل تراکنش (سفارش و رزرو) برمی‌گردد.
-- ============================================================================

alter table b2b_orders add column if not exists delivery_window_id text;
alter table b2b_orders add column if not exists delivery_window_label text;
alter table b2b_orders add column if not exists delivery_window_start time;
alter table b2b_orders add column if not exists delivery_window_end time;
alter table b2b_orders add column if not exists delivery_zone_id text;
alter table b2b_orders add column if not exists delivery_zone_name text;
alter table b2b_orders add column if not exists capacity_reserved integer not null default 0;

alter table b2b_order_items add column if not exists tier_min_qty integer;

create table if not exists b2b_delivery_window_reservations (
  delivery_date date not null,
  window_id text not null,
  reserved integer not null default 0 check (reserved >= 0),
  updated_at timestamptz not null default now(),
  primary key (delivery_date, window_id)
);

alter table b2b_delivery_window_reservations enable row level security;

create index if not exists idx_b2b_orders_window
  on b2b_orders(delivery_date, delivery_window_id);

drop trigger if exists trg_b2b_window_reservations_updated on b2b_delivery_window_reservations;
create trigger trg_b2b_window_reservations_updated
  before update on b2b_delivery_window_reservations
  for each row execute function set_updated_at();

create or replace function confirm_b2b_order_with_window(
  p_order jsonb,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_id text := trim(coalesce(p_order->>'delivery_window_id', ''));
  v_window_label text := trim(coalesce(p_order->>'delivery_window_label', ''));
  v_window_start time := nullif(p_order->>'delivery_window_start', '')::time;
  v_window_end time := nullif(p_order->>'delivery_window_end', '')::time;
  v_zone_id text := nullif(trim(coalesce(p_order->>'delivery_zone_id', '')), '');
  v_zone_name text := nullif(trim(coalesce(p_order->>'delivery_zone_name', '')), '');
  v_capacity integer := coalesce((p_order->>'window_capacity')::integer, -1);
  v_delivery_method text := coalesce(p_order->>'delivery_method', '');
  v_delivery_date date := coalesce(
    nullif(p_order->>'delivery_date', '')::date,
    (now() at time zone 'Asia/Tehran')::date
  );
  v_total_quantity integer;
  v_reserved integer;
  v_remaining integer;
  v_result jsonb;
  v_order_id uuid;
  v_item jsonb;
begin
  if p_order is null or p_items is null then
    raise exception 'b2b_window:invalid_order';
  end if;
  if v_window_id = '' then
    raise exception 'b2b_window:window_required';
  end if;
  if v_window_label = '' or v_window_start is null or v_window_end is null then
    raise exception 'b2b_window:window_invalid';
  end if;
  if v_capacity < 0 then
    raise exception 'b2b_window:capacity_invalid';
  end if;
  if v_delivery_method = 'courier' and v_zone_id is null then
    raise exception 'b2b_window:zone_required';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'b2b:empty_cart';
  end if;

  select coalesce(sum(coalesce((entry.value->>'quantity')::integer, 0)), 0)
    into v_total_quantity
    from jsonb_array_elements(p_items) as entry(value);
  if v_total_quantity <= 0 then
    raise exception 'b2b:empty_cart';
  end if;

  -- رزرو ظرفیت بازه برای همان روز؛ قفل ردیف تا سفارش‌های هم‌زمان دوباره‌شماری نکنند.
  insert into b2b_delivery_window_reservations (delivery_date, window_id, reserved)
  values (v_delivery_date, v_window_id, 0)
  on conflict (delivery_date, window_id) do nothing;

  perform pg_advisory_xact_lock(hashtext(v_delivery_date::text), hashtext(v_window_id));

  select reserved into v_reserved
    from b2b_delivery_window_reservations
    where delivery_date = v_delivery_date and window_id = v_window_id
    for update;

  v_remaining := v_capacity - v_reserved;
  if v_total_quantity > v_remaining then
    raise exception 'b2b_window:capacity_exceeded:%', greatest(v_remaining, 0);
  end if;

  -- ساخت سفارش با بررسی اتمیک موجودی، ظرفیت و حداقل تعداد نانوایی‌ها.
  v_result := create_b2b_order(p_order, p_items);
  v_order_id := nullif(v_result->>'orderId', '')::uuid;
  if v_order_id is null then
    raise exception 'b2b:tracking_conflict';
  end if;

  update b2b_delivery_window_reservations
    set reserved = reserved + v_total_quantity, updated_at = now()
    where delivery_date = v_delivery_date and window_id = v_window_id;

  update b2b_orders
    set delivery_window_id = v_window_id,
        delivery_window_label = v_window_label,
        delivery_window_start = v_window_start,
        delivery_window_end = v_window_end,
        delivery_zone_id = v_zone_id,
        delivery_zone_name = v_zone_name,
        capacity_reserved = v_total_quantity
    where id = v_order_id;

  -- ثبت پلهٔ تعداد روی اقلام برای نمایش در جزئیات سفارش.
  for v_item in
    select entry.value from jsonb_array_elements(p_items) as entry(value)
  loop
    update b2b_order_items
      set tier_min_qty = greatest(1, coalesce((v_item->>'tier_min_qty')::integer, 1))
      where order_id = v_order_id
        and bakery_slug = v_item->>'bakery_slug'
        and product_name = v_item->>'product_name';
  end loop;

  return v_result || jsonb_build_object(
    'totalQuantity', v_total_quantity,
    'capacityReserved', v_total_quantity,
    'remainingCapacity', v_remaining - v_total_quantity,
    'deliveryWindowId', v_window_id,
    'deliveryWindowLabel', v_window_label,
    'deliveryWindowStart', v_window_start,
    'deliveryWindowEnd', v_window_end,
    'deliveryZoneId', v_zone_id,
    'deliveryZoneName', v_zone_name
  );
end;
$$;

revoke all on function confirm_b2b_order_with_window(jsonb, jsonb) from public;
grant execute on function confirm_b2b_order_with_window(jsonb, jsonb) to service_role;
