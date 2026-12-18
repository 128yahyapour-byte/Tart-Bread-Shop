-- ============================================================================
-- ۰۰۲۴ — انواع تازهٔ تخفیف: پیک رایگان، بخر و ببر، تخفیف پله‌ای، هدیهٔ خوش‌آمد
-- موتور تخفیف در تابع create_store_order (همان مسیر تراکنشی فروشگاه، سفارش تلفنی
-- و تأیید سفارش اشتراک هفتگی) گسترش می‌یابد؛ کدهای درصدی و مبلغ ثابت مثل قبل
-- کار می‌کنند:
--   • free_delivery: هزینهٔ ارسال با پیک صفر می‌شود (فقط سفارش پیک)
--   • bogo: با خرید buy_qty عدد، free_qty عدد رایگان می‌شود (هر (buy+free) عدد)
--   • tier: با رسیدن تعداد هر نان به پله‌های tier_rules درصد تخفیف می‌گیرد
--   • welcome: مبلغ ثابت هدیه برای اولین سفارش مشتری
-- نوع اعمال‌شده روی سفارش (orders.discount_type) می‌ماند تا در سفارش و پنل
-- نمایش داده شود.
-- ============================================================================

alter table discount_codes drop constraint if exists discount_codes_type_check;
alter table discount_codes
  add constraint discount_codes_type_check
  check (type in ('percent', 'fixed', 'free_delivery', 'bogo', 'tier', 'welcome'));

alter table discount_codes
  add column if not exists buy_qty integer check (buy_qty is null or buy_qty between 1 and 99),
  add column if not exists free_qty integer check (free_qty is null or free_qty between 1 and 99),
  add column if not exists tier_rules jsonb check (tier_rules is null or jsonb_typeof(tier_rules) = 'array');

comment on column discount_codes.buy_qty is 'در کد بخر و ببر: تعداد نانی که مشتری می‌خرد (می‌پردازد)';
comment on column discount_codes.free_qty is 'در کد بخر و ببر: تعداد نانی که رایگان می‌شود';
comment on column discount_codes.tier_rules is 'در کد تخفیف پله‌ای: آرایه‌ای از {"minQty": عدد, "percent": درصد}';

alter table orders
  add column if not exists discount_type varchar(20);

comment on column orders.discount_type is 'نوع کد تخفیف اعمال‌شده روی سفارش (percent، fixed، free_delivery، bogo، tier، welcome)';

create or replace function create_store_order(
  p_order jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idempotency_key uuid;
  v_existing orders%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_prefix text;
  v_counter bigint;
  v_item jsonb;
  v_product products%rowtype;
  v_product_id uuid;
  v_qty integer;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_lines jsonb := '[]'::jsonb;
  v_image text;
  v_customer_id uuid;
  v_customer customers%rowtype;
  v_has_customer boolean := false;
  v_discount discount_codes%rowtype;
  v_discount_id uuid;
  v_discount_code text;
  v_discount_type text;
  v_discount_amount bigint := 0;
  v_eligible_subtotal bigint := 0;
  v_eligible boolean;
  v_used_count integer;
  v_shipping_cost bigint := 0;
  v_zone delivery_zones%rowtype;
  v_total bigint;
  v_city text;
  v_source text;
  v_buy_qty integer;
  v_free_qty integer;
  v_free_units integer;
  v_rule jsonb;
  v_tier_pct numeric;
begin
  if p_order is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'checkout:empty_cart';
  end if;
  if p_jalali_year < 1300 or p_jalali_year > 1600 then
    raise exception 'checkout:invalid_year';
  end if;
  v_source := coalesce(nullif(trim(coalesce(p_order->>'source', '')), ''), 'web');
  if v_source not in ('web', 'phone') then
    v_source := 'web';
  end if;
  v_idempotency_key := nullif(p_order->>'idempotency_key', '')::uuid;
  if v_idempotency_key is null then
    raise exception 'checkout:missing_idempotency_key';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_idempotency_key::text));
  select * into v_existing from orders where idempotency_key = v_idempotency_key;
  if found then
    return jsonb_build_object(
      'ok', true,
      'reused', true,
      'orderId', v_existing.id,
      'orderNumber', v_existing.order_number,
      'subtotal', v_existing.subtotal,
      'shippingCost', v_existing.shipping_cost,
      'discount', v_existing.discount_amount,
      'total', v_existing.total
    );
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) as entry(value)
    group by entry.value->>'productId' having count(*) > 1
  ) then
    raise exception 'checkout:duplicate_products';
  end if;
  if p_order->>'delivery_method' not in ('pickup', 'courier') then
    raise exception 'checkout:invalid_delivery';
  end if;
  if p_order->>'payment_method' not in ('card_to_card', 'cash_on_delivery') then
    raise exception 'checkout:payment_unavailable';
  end if;
  if coalesce(p_order->>'terms_accepted', 'false') <> 'true' then
    raise exception 'checkout:terms_required';
  end if;
  if p_order->>'delivery_time_slot' not in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)') then
    raise exception 'checkout:invalid_slot';
  end if;
  if (p_order->>'delivery_date') is null or (p_order->>'delivery_date')::date < (now() at time zone 'Asia/Tehran')::date then
    raise exception 'checkout:invalid_date';
  end if;
  if p_order->>'delivery_method' = 'courier' and length(trim(coalesce(p_order->>'delivery_address', ''))) < 10 then
    raise exception 'checkout:address_required';
  end if;
  if length(trim(coalesce(p_order->>'customer_name', ''))) < 2
    or trim(coalesce(p_order->>'customer_phone', '')) !~ '^09[0-9]{9}$' then
    raise exception 'checkout:invalid_contact';
  end if;

  -- Lock every product in a stable order. Price, stock and snapshots are read again here.
  perform product.id
    from products as product
    where product.id in (
      select (entry.value->>'productId')::uuid
      from jsonb_array_elements(p_items) as entry(value)
    )
    order by product.id
    for update;

  for v_item in
    select entry.value
    from jsonb_array_elements(p_items) as entry(value)
    order by entry.value->>'productId'
  loop
    v_product_id := (v_item->>'productId')::uuid;
    v_qty := (v_item->>'qty')::integer;
    if v_qty < 1 or v_qty > 99 then
      raise exception 'checkout:invalid_quantity';
    end if;
    select * into v_product from products where id = v_product_id;
    if not found or not v_product.is_active then
      raise exception 'checkout:product_unavailable';
    end if;
    if not v_product.is_available_today then
      raise exception 'checkout:product_not_today';
    end if;
    if v_product.price <= 0 then
      raise exception 'checkout:price_unavailable';
    end if;
    if v_qty < coalesce(v_product.min_order_qty, 1) or v_qty > coalesce(v_product.max_order_qty, 99) then
      raise exception 'checkout:quantity_limit';
    end if;
    if coalesce(v_product.daily_stock, 0) > 0
      and coalesce(v_product.daily_stock_used, 0) + v_qty > v_product.daily_stock then
      raise exception 'checkout:stock_unavailable';
    end if;

    v_line_total := v_product.price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    select url into v_image from product_images
      where product_id = v_product.id
      order by is_cover desc, sort_order, created_at
      limit 1;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'slug', v_product.slug,
      'categoryId', v_product.category_id,
      'image', v_image,
      'weight', v_product.weight_grams,
      'healthId', v_product.health_id,
      'unitPrice', v_product.price,
      'qty', v_qty,
      'lineTotal', v_line_total
    ));
  end loop;

  v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
  if v_customer_id is not null then
    select * into v_customer from customers where id = v_customer_id for update;
    if not found or v_customer.is_blocked then
      raise exception 'checkout:customer_unavailable';
    end if;
    v_has_customer := true;
  end if;

  v_discount_code := upper(trim(coalesce(p_order->>'discount_code', '')));
  if v_discount_code <> '' then
    select * into v_discount from discount_codes where code = v_discount_code for update;
    if not found or not v_discount.is_active then
      raise exception 'checkout:discount_invalid';
    end if;
    if v_discount.starts_at is not null and v_discount.starts_at > now() then
      raise exception 'checkout:discount_not_started';
    end if;
    if v_discount.expires_at is not null and v_discount.expires_at < now() then
      raise exception 'checkout:discount_expired';
    end if;
    if v_discount.max_uses is not null and v_discount.used_count >= v_discount.max_uses then
      raise exception 'checkout:discount_limit';
    end if;
    if v_subtotal < coalesce(v_discount.min_order_amount, 0) then
      raise exception 'checkout:discount_minimum';
    end if;
    if v_discount.vip_only and (not v_has_customer or not v_customer.is_vip) then
      raise exception 'checkout:discount_vip_only';
    end if;
    if v_discount.first_order_only and v_has_customer and coalesce(v_customer.total_orders, 0) > 0 then
      raise exception 'checkout:discount_first_order';
    end if;
    if v_discount.type = 'welcome' and v_has_customer and coalesce(v_customer.total_orders, 0) > 0 then
      raise exception 'checkout:discount_first_order';
    end if;
    if v_discount.new_customers_only and (not v_has_customer or coalesce(v_customer.total_orders, 0) > 0) then
      raise exception 'checkout:discount_new_customer';
    end if;
    if v_has_customer then
      select count(*) into v_used_count from discount_usage
        where discount_id = v_discount.id and customer_id = v_customer_id;
      if v_used_count >= coalesce(v_discount.max_uses_per_customer, 1) then
        raise exception 'checkout:discount_customer_limit';
      end if;
    end if;

    if coalesce(v_discount.applies_to, 'all') = 'all' then
      v_eligible_subtotal := v_subtotal;
    else
      for v_item in select entry.value from jsonb_array_elements(v_lines) as entry(value)
      loop
        v_eligible := case
          when v_discount.applies_to = 'product' then v_discount.applies_to_ids @> array[(v_item->>'productId')::uuid]
          when v_discount.applies_to = 'category' then v_discount.applies_to_ids @> array[(v_item->>'categoryId')::uuid]
          else false
        end;
        if v_eligible then
          v_eligible_subtotal := v_eligible_subtotal + (v_item->>'lineTotal')::bigint;
        end if;
      end loop;
      if v_eligible_subtotal = 0 then
        raise exception 'checkout:discount_products';
      end if;
    end if;

    if v_discount.type = 'percent' then
      v_discount_amount := round((v_eligible_subtotal::numeric * v_discount.value::numeric) / 100)::bigint;
      if v_discount.max_discount_amount is not null then
        v_discount_amount := least(v_discount_amount, v_discount.max_discount_amount);
      end if;
    elsif v_discount.type = 'free_delivery' then
      -- مبلغ پس از محاسبهٔ هزینهٔ ارسال (پایین‌تر) برابر همان هزینه می‌شود.
      v_discount_amount := 0;
    elsif v_discount.type = 'welcome' then
      v_discount_amount := least(v_discount.value, v_subtotal);
      if v_discount.max_discount_amount is not null then
        v_discount_amount := least(v_discount_amount, v_discount.max_discount_amount);
      end if;
    elsif v_discount.type = 'bogo' then
      v_buy_qty := coalesce(v_discount.buy_qty, 0);
      v_free_qty := coalesce(v_discount.free_qty, 0);
      if v_buy_qty < 1 or v_free_qty < 1 then
        raise exception 'checkout:discount_invalid';
      end if;
      for v_item in select entry.value from jsonb_array_elements(v_lines) as entry(value)
      loop
        v_eligible := case
          when coalesce(v_discount.applies_to, 'all') = 'all' then true
          when v_discount.applies_to = 'product' then v_discount.applies_to_ids @> array[(v_item->>'productId')::uuid]
          when v_discount.applies_to = 'category' then v_discount.applies_to_ids @> array[(v_item->>'categoryId')::uuid]
          else false
        end;
        if v_eligible then
          v_free_units := ((v_item->>'qty')::integer / (v_buy_qty + v_free_qty)) * v_free_qty;
          if v_free_units > 0 then
            v_discount_amount := v_discount_amount + v_free_units * (v_item->>'unitPrice')::bigint;
          end if;
        end if;
      end loop;
      if v_discount_amount <= 0 then
        raise exception 'checkout:discount_bogo_not_met';
      end if;
      if v_discount.max_discount_amount is not null then
        v_discount_amount := least(v_discount_amount, v_discount.max_discount_amount);
      end if;
    elsif v_discount.type = 'tier' then
      for v_item in select entry.value from jsonb_array_elements(v_lines) as entry(value)
      loop
        v_eligible := case
          when coalesce(v_discount.applies_to, 'all') = 'all' then true
          when v_discount.applies_to = 'product' then v_discount.applies_to_ids @> array[(v_item->>'productId')::uuid]
          when v_discount.applies_to = 'category' then v_discount.applies_to_ids @> array[(v_item->>'categoryId')::uuid]
          else false
        end;
        if v_eligible then
          v_tier_pct := 0;
          for v_rule in
            select entry.value from jsonb_array_elements(coalesce(v_discount.tier_rules, '[]'::jsonb)) as entry(value)
          loop
            if coalesce((v_rule->>'minQty')::integer, 0) <= (v_item->>'qty')::integer
              and coalesce((v_rule->>'percent')::numeric, 0) > v_tier_pct then
              v_tier_pct := (v_rule->>'percent')::numeric;
            end if;
          end loop;
          if v_tier_pct > 0 then
            v_discount_amount := v_discount_amount
              + round((v_item->>'lineTotal')::numeric * v_tier_pct / 100)::bigint;
          end if;
        end if;
      end loop;
      if v_discount_amount <= 0 then
        raise exception 'checkout:discount_tier_not_met';
      end if;
      if v_discount.max_discount_amount is not null then
        v_discount_amount := least(v_discount_amount, v_discount.max_discount_amount);
      end if;
    else
      -- percent/fixed قدیمی و هر نوع ناشناخته مثل مبلغ ثابت رفتار می‌کند.
      v_discount_amount := least(v_discount.value, v_eligible_subtotal);
    end if;
    v_discount_amount := greatest(0, least(v_discount_amount, v_subtotal));
    v_discount_id := v_discount.id;
    v_discount_type := v_discount.type;
  end if;

  if p_order->>'delivery_method' = 'courier' then
    if nullif(p_order->>'delivery_zone_id', '') is not null then
      select * into v_zone from delivery_zones
        where id = (p_order->>'delivery_zone_id')::uuid and is_active
        limit 1
        for share;
    end if;
    if v_zone.id is null then
      select * into v_zone from delivery_zones
        where is_active
        order by sort_order
        limit 1
        for share;
    end if;
    if v_zone.id is null then
      raise exception 'checkout:courier_unavailable';
    end if;
    if v_zone.free_delivery_threshold is not null and v_subtotal >= v_zone.free_delivery_threshold then
      v_shipping_cost := 0;
    else
      v_shipping_cost := coalesce(v_zone.base_cost, 0);
    end if;
  end if;

  if v_discount_type = 'free_delivery' then
    if p_order->>'delivery_method' <> 'courier' then
      raise exception 'checkout:discount_delivery_only';
    end if;
    v_discount_amount := greatest(0, least(v_shipping_cost, v_subtotal));
  end if;

  v_total := greatest(0, v_subtotal - v_discount_amount + v_shipping_cost);
  v_prefix := 'NT-' || p_jalali_year::text || '-';
  insert into order_number_counters(jalali_year, next_value)
  values (
    p_jalali_year,
    coalesce((
      select max(substring(order_number from char_length(v_prefix) + 1)::bigint) + 1
      from orders
      where order_number ~ ('^NT-' || p_jalali_year::text || '-[0-9]+$')
    ), 1)
  ) on conflict (jalali_year) do nothing;
  update order_number_counters
    set next_value = next_value + 1
    where jalali_year = p_jalali_year
    returning next_value - 1 into v_counter;
  v_order_number := v_prefix || lpad(v_counter::text, 4, '0');

  insert into orders (
    order_number, idempotency_key, tracking_token_hash, customer_id,
    customer_name, customer_phone, customer_email,
    delivery_address, delivery_city, delivery_method, delivery_time_slot, delivery_date, delivery_notes,
    payment_method, payment_status, status, subtotal, shipping_cost, discount_amount, discount_code, discount_type, total,
    customer_notes, source, ip_address, user_agent
  ) values (
    v_order_number, v_idempotency_key, p_order->>'tracking_token_hash', v_customer_id,
    trim(p_order->>'customer_name'), trim(p_order->>'customer_phone'), nullif(trim(coalesce(p_order->>'customer_email', '')), ''),
    case when p_order->>'delivery_method' = 'courier' then trim(p_order->>'delivery_address') else null end,
    coalesce(nullif(trim(p_order->>'delivery_city'), ''), 'کاشمر'), p_order->>'delivery_method', p_order->>'delivery_time_slot', (p_order->>'delivery_date')::date, nullif(trim(coalesce(p_order->>'delivery_notes', '')), ''),
    p_order->>'payment_method', 'pending', 'new', v_subtotal, v_shipping_cost, v_discount_amount, nullif(v_discount_code, ''), v_discount_type, v_total,
    nullif(trim(coalesce(p_order->>'delivery_notes', '')), ''), v_source,
    nullif(p_order->>'ip', '')::inet, nullif(p_order->>'user_agent', '')
  ) returning id into v_order_id;

  insert into order_items (
    order_id, product_id, product_name, product_slug, product_image, product_weight, health_id,
    unit_price, quantity, line_total
  )
  select
    v_order_id,
    (line.value->>'productId')::uuid,
    line.value->>'name',
    line.value->>'slug',
    line.value->>'image',
    nullif(line.value->>'weight', '')::integer,
    line.value->>'healthId',
    (line.value->>'unitPrice')::bigint,
    (line.value->>'qty')::integer,
    (line.value->>'lineTotal')::bigint
  from jsonb_array_elements(v_lines) as line(value);

  for v_item in select line.value from jsonb_array_elements(v_lines) as line(value)
  loop
    update products
    set daily_stock_used = case
          when coalesce(daily_stock, 0) > 0 then coalesce(daily_stock_used, 0) + (v_item->>'qty')::integer
          else daily_stock_used
        end,
        sold_count = coalesce(sold_count, 0) + (v_item->>'qty')::integer
    where id = (v_item->>'productId')::uuid;
  end loop;

  insert into order_status_history(order_id, from_status, to_status, note)
  values (
    v_order_id,
    null,
    'new',
    case when v_source = 'phone' then 'ثبت سفارش تلفنی در پنل مدیریت' else 'ثبت سفارش از فروشگاه اینترنتی' end
  );

  if v_discount_id is not null then
    insert into discount_usage(discount_id, order_id, customer_id, discount_amount)
    values (v_discount_id, v_order_id, v_customer_id, v_discount_amount);
    update discount_codes set used_count = coalesce(used_count, 0) + 1 where id = v_discount_id;
  end if;

  if v_has_customer then
    update customers
    set total_orders = coalesce(total_orders, 0) + 1,
        total_spent = coalesce(total_spent, 0) + v_total,
        average_order_value = round((coalesce(total_spent, 0) + v_total)::numeric / (coalesce(total_orders, 0) + 1))::bigint,
        last_order_at = now()
    where id = v_customer_id;
    delete from customer_cart_items where customer_id = v_customer_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'reused', false,
    'orderId', v_order_id,
    'orderNumber', v_order_number,
    'subtotal', v_subtotal,
    'shippingCost', v_shipping_cost,
    'discount', v_discount_amount,
    'total', v_total
  );
end;
$$;

revoke all on function create_store_order(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order(jsonb, jsonb, integer) to service_role;
