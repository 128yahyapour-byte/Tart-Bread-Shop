-- ============================================================================
-- ۰۰۵۴ — ظرفیت بازهٔ تحویل در ثبت سفارش، پیش‌فرض ۵۰ برای روزهای بدون تنظیم،
-- برگشت موجودی روزانه با لغو/مرجوعی سفارش‌های عادی (به‌جز فروش حضوری که
-- تابع void_pos_sale خودش موجودی را برمی‌گرداند) و هم‌راستایی تغییر زمان تحویل.
-- ============================================================================

-- نشانهٔ برگشت‌خورده‌بودن موجودی سفارش تا لغو/بازگردانی دوباره دو بار کم نشود
alter table orders add column if not exists stock_voided_at timestamptz;

-- ─── ثبت سفارش فروشگاه با کنترل ظرفیت بازهٔ تحویل ───────────────────────────
-- نسخهٔ ۰۰۲۶ هنگام بازنویسی تابع، کنترل ظرفیت ۰۰۰۹ را از دست داده بود؛ این‌جا
-- دوباره پیش از نهایی‌شدن سفارش (در همان تراکنش) بررسی می‌شود. اگر برای آن روز
-- ظرفیتی تعریف نشده باشد، مثل مسیر /api/delivery-slots ظرفیت پیش‌فرض ۵۰ است.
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
  v_discount bigint := 0;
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
  v_discount_result jsonb;
  v_discount_item jsonb;
  v_lines jsonb;
  v_requested_error text;
  v_primary_code text;
  v_primary_type text;
  v_idx integer;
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

  -- کد (های) تخفیف پس از ساخت سفارش و در همین تراکنش اعمال می‌شوند.
  v_payload := jsonb_set(v_payload, '{discount_code}', to_jsonb(''::text), true);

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

  perform pg_advisory_xact_lock(hashtext(v_delivery_date::text), hashtext(v_delivery_method));
  select capacity into v_slot_capacity
    from delivery_slot_capacities
    where delivery_date = v_delivery_date
      and delivery_method = v_delivery_method
      and delivery_time_slot = v_delivery_slot
    for update;
  if not found then
    v_slot_capacity := 50;
  end if;

  select count(*) into v_reserved_count
    from orders
    where delivery_date = v_delivery_date
      and delivery_method = v_delivery_method
      and delivery_time_slot = v_delivery_slot
      and status not in ('cancelled', 'returned');
  if v_reserved_count > v_slot_capacity then
    raise exception 'checkout:slot_full';
  end if;

  select total, shipping_cost, customer_id into v_old_total, v_old_shipping, v_customer_id
    from orders where id = v_order_id for update;

  v_subtotal := (v_result->>'subtotal')::bigint;
  if v_delivery_method = 'courier' then
    if v_zone.free_delivery_threshold is not null and v_subtotal >= v_zone.free_delivery_threshold then
      v_shipping := 0;
    else
      v_shipping := coalesce(v_zone.base_cost, 0);
    end if;
  end if;

  select jsonb_agg(jsonb_build_object(
    'productId', oi.product_id,
    'categoryId', p.category_id,
    'lineTotal', oi.line_total,
    'unitPrice', oi.unit_price,
    'qty', oi.quantity
  ))
    into v_lines
    from order_items oi
    join products p on p.id = oi.product_id
    where oi.order_id = v_order_id;

  v_discount_result := resolve_store_discounts(
    p_order->>'discount_code',
    v_subtotal,
    coalesce(v_lines, '[]'::jsonb),
    v_customer_id,
    trim(coalesce(p_order->>'referral_code', '')) <> '',
    coalesce(nullif(p_order->>'loyalty_points_to_redeem', '')::integer, 0),
    v_delivery_method,
    v_shipping,
    true
  );
  v_requested_error := nullif(v_discount_result->>'requestedError', '');
  if v_requested_error is not null then
    raise exception '%', v_requested_error;
  end if;

  v_discount := coalesce((v_discount_result->>'discountAmount')::bigint, 0);
  v_primary_code := nullif(v_discount_result->>'primaryCode', '');
  v_primary_type := nullif(v_discount_result->>'primaryType', '');
  update orders
    set discount_amount = v_discount,
        discount_code = v_primary_code,
        discount_type = v_primary_type
    where id = v_order_id;

  if jsonb_array_length(coalesce(v_discount_result->'discounts', '[]'::jsonb)) > 0 then
    for v_idx in 0 .. jsonb_array_length(v_discount_result->'discounts') - 1 loop
      v_discount_item := v_discount_result->'discounts'->v_idx;
      insert into discount_usage(discount_id, order_id, customer_id, discount_amount)
      values (
        (v_discount_item->>'id')::uuid,
        v_order_id,
        v_customer_id,
        coalesce((v_discount_item->>'amount')::bigint, 0)
      );
      update discount_codes
        set used_count = coalesce(used_count, 0) + 1
        where id = (v_discount_item->>'id')::uuid;
    end loop;
  end if;

  v_result := jsonb_set(v_result, '{discount}', to_jsonb(v_discount), true);
  v_result := jsonb_set(v_result, '{discountCode}', to_jsonb(coalesce(v_primary_code, '')), true);
  v_result := jsonb_set(v_result, '{discountType}', to_jsonb(coalesce(v_primary_type, '')), true);
  v_result := jsonb_set(v_result, '{appliedDiscounts}', coalesce(v_discount_result->'discounts', '[]'::jsonb), true);
  v_result := jsonb_set(v_result, '{combineWithPoints}', to_jsonb(coalesce((v_discount_result->>'combineWithPoints')::boolean, true)), true);
  v_result := jsonb_set(v_result, '{combineWithReferral}', to_jsonb(coalesce((v_discount_result->>'combineWithReferral')::boolean, true)), true);

  v_total := greatest(0, v_subtotal - v_discount + v_shipping);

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

-- ─── تغییر زمان تحویل: ظرفیت پیش‌فرض ۵۰ و قفل هم‌راستا با ثبت سفارش ────────
create or replace function reschedule_order_delivery(
  p_order_id uuid,
  p_delivery_date date,
  p_delivery_time_slot text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_capacity integer;
  v_reserved_count bigint;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'reschedule:not_found';
  end if;

  if v_order.status not in ('new', 'confirmed') then
    raise exception 'reschedule:status';
  end if;
  if v_order.delivery_method not in ('pickup', 'courier') then
    raise exception 'reschedule:invalid_delivery';
  end if;
  if p_delivery_time_slot not in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)') then
    raise exception 'reschedule:invalid_slot';
  end if;
  if p_delivery_date is null or p_delivery_date < v_today then
    raise exception 'reschedule:invalid_date';
  end if;

  if v_order.delivery_date = p_delivery_date and v_order.delivery_time_slot = p_delivery_time_slot then
    return jsonb_build_object(
      'ok', true,
      'unchanged', true,
      'deliveryDate', v_order.delivery_date,
      'deliveryTimeSlot', v_order.delivery_time_slot
    );
  end if;

  -- Serialize with blackout edits and other reservations for the same day/method.
  perform pg_advisory_xact_lock(hashtext(p_delivery_date::text), hashtext(v_order.delivery_method));

  if exists (
    select 1
    from delivery_blackouts
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and (closed_slots is null or p_delivery_time_slot = any(closed_slots))
  ) then
    raise exception 'reschedule:blackout';
  end if;

  select capacity into v_capacity
    from delivery_slot_capacities
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and delivery_time_slot = p_delivery_time_slot
    for update;
  if not found then
    v_capacity := 50;
  end if;

  select count(*) into v_reserved_count
    from orders
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and delivery_time_slot = p_delivery_time_slot
      and status not in ('cancelled', 'returned')
      and id <> v_order.id;
  if v_reserved_count >= v_capacity then
    raise exception 'reschedule:slot_full';
  end if;

  update orders
  set delivery_date = p_delivery_date,
      delivery_time_slot = p_delivery_time_slot
  where id = v_order.id;

  insert into order_status_history(order_id, from_status, to_status, note)
  values (v_order.id, v_order.status, v_order.status, 'تغییر زمان تحویل توسط مشتری');

  return jsonb_build_object(
    'ok', true,
    'unchanged', false,
    'deliveryDate', p_delivery_date,
    'deliveryTimeSlot', p_delivery_time_slot
  );
end;
$$;

revoke all on function reschedule_order_delivery(uuid, date, text) from public, anon, authenticated;
grant execute on function reschedule_order_delivery(uuid, date, text) to service_role;

-- ─── برگشت موجودی روزانه با لغو یا مرجوعی سفارش‌های عادی ────────────────────
-- فروش حضوری (source = 'pos') موجودی را در تابع void_pos_sale خودش برمی‌گرداند
-- تا این تریگر دوباره کم نکند. اگر وضعیت از لغو/مرجوعی به حالت فعال برگردانده
-- شود، موجودی دوباره رزرو می‌شود تا لغو بعدی هم درست حساب شود.
create or replace function adjust_order_stock_on_void()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_created_today boolean;
  v_was_void boolean;
  v_is_void boolean;
  v_item record;
begin
  if coalesce(old.source, '') = 'pos' or coalesce(new.source, '') = 'pos' then
    return new;
  end if;

  v_created_today := (coalesce(old.created_at, now()) at time zone 'Asia/Tehran')::date = v_today;
  v_was_void := old.status in ('cancelled', 'returned');
  v_is_void := new.status in ('cancelled', 'returned');

  if v_is_void and not v_was_void and new.stock_voided_at is null then
    for v_item in
      select product_id, quantity from order_items
      where order_id = new.id and product_id is not null
    loop
      update products
        set sold_count = greatest(coalesce(sold_count, 0) - v_item.quantity, 0),
            daily_stock_used = case
              when v_created_today and daily_stock_date = v_today and coalesce(daily_stock, 0) > 0
                then greatest(coalesce(daily_stock_used, 0) - v_item.quantity, 0)
              else daily_stock_used
            end
        where id = v_item.product_id;
    end loop;
    update orders set stock_voided_at = now() where id = new.id;
    return new;
  end if;

  if not v_is_void and v_was_void and new.stock_voided_at is not null then
    for v_item in
      select product_id, quantity from order_items
      where order_id = new.id and product_id is not null
    loop
      update products
        set sold_count = coalesce(sold_count, 0) + v_item.quantity,
            daily_stock_used = case
              when v_created_today and daily_stock_date = v_today and coalesce(daily_stock, 0) > 0
                then coalesce(daily_stock_used, 0) + v_item.quantity
              else daily_stock_used
            end
        where id = v_item.product_id;
    end loop;
    update orders set stock_voided_at = null where id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_adjust_stock_void on orders;
create trigger trg_orders_adjust_stock_void
  after update of status on orders
  for each row execute function adjust_order_stock_on_void();
