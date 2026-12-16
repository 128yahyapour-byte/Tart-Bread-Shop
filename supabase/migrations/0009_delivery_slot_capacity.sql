-- Capacity is tracked separately for each day, delivery method and time slot.
create table if not exists delivery_slot_capacities (
  delivery_date date not null,
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  delivery_time_slot text not null check (delivery_time_slot in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)')),
  capacity integer not null check (capacity >= 0),
  updated_by uuid references admin_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (delivery_date, delivery_method, delivery_time_slot)
);

alter table delivery_slot_capacities enable row level security;

create index if not exists idx_orders_delivery_capacity
  on orders(delivery_date, delivery_method, delivery_time_slot)
  where status <> 'cancelled';

-- Serialize reservations on the configured capacity row. The order itself is
-- created first inside this same transaction; raising an exception rolls it back.
create or replace function create_store_order_with_zone(
  p_order jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payload jsonb := p_order;
  v_method text := p_order->>'payment_method';
  v_delivery_method text := p_order->>'delivery_method';
  v_delivery_date date := nullif(p_order->>'delivery_date', '')::date;
  v_delivery_slot text := p_order->>'delivery_time_slot';
  v_zone delivery_zones%rowtype;
  v_zone_id uuid;
  v_result jsonb;
  v_order_id uuid;
  v_reused boolean;
  v_existing_method text;
  v_existing_zone_id uuid;
  v_existing_delivery_method text;
  v_existing_delivery_date date;
  v_existing_delivery_slot text;
  v_subtotal bigint;
  v_discount bigint;
  v_old_shipping bigint;
  v_old_total bigint;
  v_shipping bigint := 0;
  v_total bigint;
  v_customer_id uuid;
  v_customer customers%rowtype;
  v_adjusted_spent bigint;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_slot_capacity integer;
  v_reserved_count bigint;
begin
  if v_method not in ('card_to_card', 'cash_on_delivery', 'online') then
    raise exception 'checkout:payment_unavailable';
  end if;

  if v_delivery_method = 'courier' then
    v_zone_id := nullif(p_order->>'delivery_zone_id', '')::uuid;
    if v_zone_id is null then
      raise exception 'checkout:zone_required';
    end if;
    select * into v_zone from delivery_zones where id = v_zone_id and is_active for share;
    if not found then
      raise exception 'checkout:zone_unavailable';
    end if;
    if v_method = 'cash_on_delivery' and not v_zone.cash_on_delivery_enabled then
      raise exception 'checkout:cod_unavailable';
    end if;
  elsif v_method = 'cash_on_delivery' then
    raise exception 'checkout:cod_unavailable';
  end if;

  if v_method = 'online' then
    v_payload := jsonb_set(p_order, '{payment_method}', to_jsonb('card_to_card'::text), true);
  end if;

  perform product.id
    from products as product
    where product.id in (
      select (entry.value->>'productId')::uuid
      from jsonb_array_elements(p_items) as entry(value)
    )
    order by product.id
    for update;

  update products as product
  set daily_stock_used = 0,
      daily_stock_date = v_today
  where product.id in (
    select (entry.value->>'productId')::uuid
    from jsonb_array_elements(p_items) as entry(value)
  )
    and product.daily_stock_date is distinct from v_today;

  v_result := create_store_order(v_payload, p_items, p_jalali_year);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  v_order_id := (v_result->>'orderId')::uuid;
  v_reused := coalesce((v_result->>'reused')::boolean, false);

  if v_reused then
    select payment_method, delivery_zone_id, delivery_method, delivery_date, delivery_time_slot
      into v_existing_method, v_existing_zone_id, v_existing_delivery_method, v_existing_delivery_date, v_existing_delivery_slot
      from orders where id = v_order_id;
    if v_existing_method is distinct from v_method
      or v_existing_zone_id is distinct from v_zone_id
      or v_existing_delivery_method is distinct from v_delivery_method
      or v_existing_delivery_date is distinct from v_delivery_date
      or v_existing_delivery_slot is distinct from v_delivery_slot then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return v_result;
  end if;

  select capacity into v_slot_capacity
    from delivery_slot_capacities
    where delivery_date = v_delivery_date
      and delivery_method = v_delivery_method
      and delivery_time_slot = v_delivery_slot
    for update;
  if not found then
    raise exception 'checkout:slot_unavailable';
  end if;

  select count(*) into v_reserved_count
    from orders
    where delivery_date = v_delivery_date
      and delivery_method = v_delivery_method
      and delivery_time_slot = v_delivery_slot
      and status <> 'cancelled';
  if v_reserved_count > v_slot_capacity then
    raise exception 'checkout:slot_full';
  end if;

  v_subtotal := (v_result->>'subtotal')::bigint;
  v_discount := (v_result->>'discount')::bigint;
  if v_delivery_method = 'courier' then
    if v_zone.free_delivery_threshold is not null and v_subtotal >= v_zone.free_delivery_threshold then
      v_shipping := 0;
    else
      v_shipping := coalesce(v_zone.base_cost, 0);
    end if;
  end if;
  v_total := greatest(0, v_subtotal - v_discount + v_shipping);

  select total, shipping_cost, customer_id into v_old_total, v_old_shipping, v_customer_id
    from orders where id = v_order_id for update;
  update orders
    set delivery_zone_id = case when v_delivery_method = 'courier' then v_zone_id else null end,
        shipping_cost = v_shipping,
        total = v_total,
        payment_method = v_method,
        payment_gateway = case when v_method = 'online' then 'zarinpal' else null end
    where id = v_order_id;

  if v_customer_id is not null and v_old_total is distinct from v_total then
    select * into v_customer from customers where id = v_customer_id for update;
    if found then
      v_adjusted_spent := greatest(0, coalesce(v_customer.total_spent, 0) + v_total - coalesce(v_old_total, 0));
      update customers
        set total_spent = v_adjusted_spent,
            average_order_value = case
              when coalesce(v_customer.total_orders, 0) > 0
                then round(v_adjusted_spent::numeric / v_customer.total_orders)::bigint
              else v_adjusted_spent
            end
        where id = v_customer_id;
    end if;
  end if;

  v_result := jsonb_set(v_result, '{shippingCost}', to_jsonb(v_shipping), true);
  v_result := jsonb_set(v_result, '{total}', to_jsonb(v_total), true);
  return v_result;
end;
$$;

revoke all on function create_store_order_with_zone(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_zone(jsonb, jsonb, integer) to service_role;
