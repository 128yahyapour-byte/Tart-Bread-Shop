-- Track production usage by Tehran-local day while preserving the existing checkout transaction.
alter table products
  add column if not exists daily_stock_date date;

alter table products
  alter column daily_stock_date set default ((now() at time zone 'Asia/Tehran')::date);

-- The checkout counter already represented orders placed today. Rebuild it from
-- today's order items so the first deployment has a trustworthy dated value.
update products as product
set daily_stock_date = (now() at time zone 'Asia/Tehran')::date,
    daily_stock_used = coalesce((
      select sum(item.quantity)::integer
      from order_items as item
      join orders as placed_order on placed_order.id = item.order_id
      where item.product_id = product.id
        and (placed_order.created_at at time zone 'Asia/Tehran')::date = (now() at time zone 'Asia/Tehran')::date
    ), 0);

alter table products
  alter column daily_stock_date set not null;

create or replace function maintain_product_daily_stock_usage()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_sold_delta integer;
begin
  v_sold_delta := coalesce(new.sold_count, 0) - coalesce(old.sold_count, 0);
  if v_sold_delta > 0 then
    if new.daily_stock_date is distinct from v_today then
      new.daily_stock_used := v_sold_delta;
      new.daily_stock_date := v_today;
    else
      new.daily_stock_used := coalesce(old.daily_stock_used, 0) + v_sold_delta;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_products_daily_stock_usage on products;
create trigger trg_products_daily_stock_usage
  before update of sold_count on products
  for each row execute function maintain_product_daily_stock_usage();

-- Reset stale counters for the locked checkout rows before the legacy creator
-- performs its stock checks. The usage trigger also counts orders for unlimited
-- products, so switching a product back to a limit does not lose today's sales.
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
  v_zone delivery_zones%rowtype;
  v_zone_id uuid;
  v_result jsonb;
  v_order_id uuid;
  v_reused boolean;
  v_existing_method text;
  v_existing_zone_id uuid;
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
    select payment_method, delivery_zone_id into v_existing_method, v_existing_zone_id
      from orders where id = v_order_id;
    if v_existing_method is distinct from v_method or v_existing_zone_id is distinct from v_zone_id then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return v_result;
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
