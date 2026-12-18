-- ============================================================================
-- ۰۰۲۶ — تخفیف خودکار، ترکیب با امتیاز و کد معرف، و روی‌هم‌افتادن کدها
-- قواعد انتخاب کد تخفیف در یک تابع سرور انجام می‌شود و هم پیش‌نمایش سبد/تسویه
-- و هم ثبت نهایی سفارش از همان تابع استفاده می‌کنند. هر تخفیف اعمال‌شده یک
-- ردیف در discount_usage می‌سازد. انواع تخفیف (درصدی، ثابت، پیک رایگان، بخر و
-- ببر، پله‌ای و هدیهٔ خوش‌آمد) همه پشتیبانی می‌شوند.
-- ============================================================================

alter table discount_codes
  add column if not exists auto_apply boolean not null default false,
  add column if not exists stackable boolean not null default false,
  add column if not exists combine_with_points boolean not null default true,
  add column if not exists combine_with_referral boolean not null default true;

create index if not exists idx_discount_codes_auto_apply
  on discount_codes(auto_apply)
  where auto_apply = true;

-- ─── ارزیابی یک کد تخفیف با قواعد فروشگاه ──────────────────────────────────

create or replace function evaluate_store_discount(
  p_discount_id uuid,
  p_subtotal bigint,
  p_lines jsonb,
  p_customer_id uuid,
  p_has_referral boolean,
  p_points_requested integer,
  p_delivery_method text,
  p_shipping bigint
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_discount discount_codes%rowtype;
  v_customer customers%rowtype;
  v_has_customer boolean := false;
  v_eligible_subtotal bigint := 0;
  v_line jsonb;
  v_eligible boolean;
  v_used_count integer;
  v_amount bigint := 0;
  v_idx integer;
  v_rule_idx integer;
  v_buy_qty integer;
  v_free_qty integer;
  v_free_units integer;
  v_rule jsonb;
  v_tier_pct numeric;
  v_type text;
begin
  select * into v_discount from discount_codes where id = p_discount_id;
  if not found or not v_discount.is_active then
    return jsonb_build_object('error', 'checkout:discount_invalid', 'amount', 0, 'type', null);
  end if;
  v_type := coalesce(v_discount.type, 'fixed');

  if v_discount.starts_at is not null and v_discount.starts_at > now() then
    return jsonb_build_object('error', 'checkout:discount_not_started', 'amount', 0, 'type', v_type);
  end if;
  if v_discount.expires_at is not null and v_discount.expires_at < now() then
    return jsonb_build_object('error', 'checkout:discount_expired', 'amount', 0, 'type', v_type);
  end if;
  if v_discount.max_uses is not null and coalesce(v_discount.used_count, 0) >= v_discount.max_uses then
    return jsonb_build_object('error', 'checkout:discount_limit', 'amount', 0, 'type', v_type);
  end if;
  if coalesce(p_subtotal, 0) < coalesce(v_discount.min_order_amount, 0) then
    return jsonb_build_object('error', 'checkout:discount_minimum', 'amount', 0, 'type', v_type);
  end if;

  if p_customer_id is not null then
    select * into v_customer from customers where id = p_customer_id;
    v_has_customer := found;
  end if;

  if v_discount.vip_only and (not v_has_customer or not coalesce(v_customer.is_vip, false)) then
    return jsonb_build_object('error', 'checkout:discount_vip_only', 'amount', 0, 'type', v_type);
  end if;
  if v_discount.first_order_only and v_has_customer and coalesce(v_customer.total_orders, 0) > 0 then
    return jsonb_build_object('error', 'checkout:discount_first_order', 'amount', 0, 'type', v_type);
  end if;
  if v_type = 'welcome' and v_has_customer and coalesce(v_customer.total_orders, 0) > 0 then
    return jsonb_build_object('error', 'checkout:discount_first_order', 'amount', 0, 'type', v_type);
  end if;
  if v_discount.new_customers_only and (not v_has_customer or coalesce(v_customer.total_orders, 0) > 0) then
    return jsonb_build_object('error', 'checkout:discount_new_customer', 'amount', 0, 'type', v_type);
  end if;
  if v_has_customer then
    select count(*) into v_used_count from discount_usage
      where discount_id = v_discount.id and customer_id = p_customer_id;
    if v_used_count >= coalesce(v_discount.max_uses_per_customer, 1) then
      return jsonb_build_object('error', 'checkout:discount_customer_limit', 'amount', 0, 'type', v_type);
    end if;
  end if;

  if coalesce(p_has_referral, false) and coalesce(v_discount.combine_with_referral, true) = false then
    return jsonb_build_object('error', 'checkout:discount_referral_combine', 'amount', 0, 'type', v_type);
  end if;
  if coalesce(p_points_requested, 0) > 0 and coalesce(v_discount.combine_with_points, true) = false then
    return jsonb_build_object('error', 'checkout:discount_points_combine', 'amount', 0, 'type', v_type);
  end if;

  if v_type = 'free_delivery'
    and p_delivery_method is not null and p_delivery_method <> '' and p_delivery_method <> 'courier' then
    return jsonb_build_object('error', 'checkout:discount_delivery_only', 'amount', 0, 'type', v_type);
  end if;

  if coalesce(v_discount.applies_to, 'all') = 'all' then
    v_eligible_subtotal := coalesce(p_subtotal, 0);
  else
    if p_lines is not null and jsonb_array_length(p_lines) > 0 then
      for v_idx in 0 .. jsonb_array_length(p_lines) - 1 loop
        v_line := p_lines->v_idx;
        v_eligible := case
          when v_discount.applies_to = 'product' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'productId', '')::uuid], false)
          when v_discount.applies_to = 'category' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'categoryId', '')::uuid], false)
          else false
        end;
        if v_eligible then
          v_eligible_subtotal := v_eligible_subtotal + coalesce((v_line->>'lineTotal')::bigint, 0);
        end if;
      end loop;
    end if;
    if v_eligible_subtotal <= 0 then
      return jsonb_build_object('error', 'checkout:discount_products', 'amount', 0, 'type', v_type);
    end if;
  end if;

  if v_type = 'percent' then
    v_amount := round((v_eligible_subtotal::numeric * v_discount.value::numeric) / 100)::bigint;
    if v_discount.max_discount_amount is not null then
      v_amount := least(v_amount, v_discount.max_discount_amount);
    end if;
  elsif v_type = 'free_delivery' then
    if p_delivery_method is not null and p_delivery_method <> '' then
      v_amount := least(greatest(coalesce(p_shipping, 0), 0), coalesce(p_subtotal, 0));
    else
      v_amount := 0;
    end if;
  elsif v_type = 'welcome' then
    v_amount := least(v_discount.value, coalesce(p_subtotal, 0));
    if v_discount.max_discount_amount is not null then
      v_amount := least(v_amount, v_discount.max_discount_amount);
    end if;
  elsif v_type = 'bogo' then
    v_buy_qty := coalesce(v_discount.buy_qty, 0);
    v_free_qty := coalesce(v_discount.free_qty, 0);
    if v_buy_qty < 1 or v_free_qty < 1 then
      return jsonb_build_object('error', 'checkout:discount_invalid', 'amount', 0, 'type', v_type);
    end if;
    if p_lines is not null and jsonb_array_length(p_lines) > 0 then
      for v_idx in 0 .. jsonb_array_length(p_lines) - 1 loop
        v_line := p_lines->v_idx;
        v_eligible := case
          when coalesce(v_discount.applies_to, 'all') = 'all' then true
          when v_discount.applies_to = 'product' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'productId', '')::uuid], false)
          when v_discount.applies_to = 'category' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'categoryId', '')::uuid], false)
          else false
        end;
        if v_eligible then
          v_free_units := ((nullif(v_line->>'qty', '')::integer) / (v_buy_qty + v_free_qty)) * v_free_qty;
          if v_free_units > 0 then
            v_amount := v_amount + v_free_units * coalesce((v_line->>'unitPrice')::bigint, 0);
          end if;
        end if;
      end loop;
    end if;
    if v_amount <= 0 then
      return jsonb_build_object('error', 'checkout:discount_bogo_not_met', 'amount', 0, 'type', v_type);
    end if;
    if v_discount.max_discount_amount is not null then
      v_amount := least(v_amount, v_discount.max_discount_amount);
    end if;
  elsif v_type = 'tier' then
    if p_lines is not null and jsonb_array_length(p_lines) > 0 then
      for v_idx in 0 .. jsonb_array_length(p_lines) - 1 loop
        v_line := p_lines->v_idx;
        v_eligible := case
          when coalesce(v_discount.applies_to, 'all') = 'all' then true
          when v_discount.applies_to = 'product' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'productId', '')::uuid], false)
          when v_discount.applies_to = 'category' then
            coalesce(v_discount.applies_to_ids @> array[nullif(v_line->>'categoryId', '')::uuid], false)
          else false
        end;
        if v_eligible then
          v_tier_pct := 0;
          if v_discount.tier_rules is not null and jsonb_array_length(v_discount.tier_rules) > 0 then
            for v_rule_idx in 0 .. jsonb_array_length(v_discount.tier_rules) - 1 loop
              v_rule := v_discount.tier_rules->v_rule_idx;
              if coalesce((v_rule->>'minQty')::integer, 0) <= coalesce((v_line->>'qty')::integer, 0)
                and coalesce((v_rule->>'percent')::numeric, 0) > v_tier_pct then
                v_tier_pct := coalesce((v_rule->>'percent')::numeric, 0);
              end if;
            end loop;
          end if;
          if v_tier_pct > 0 then
            v_amount := v_amount
              + round((coalesce((v_line->>'lineTotal')::numeric, 0) * v_tier_pct) / 100)::bigint;
          end if;
        end if;
      end loop;
    end if;
    if v_amount <= 0 then
      return jsonb_build_object('error', 'checkout:discount_tier_not_met', 'amount', 0, 'type', v_type);
    end if;
    if v_discount.max_discount_amount is not null then
      v_amount := least(v_amount, v_discount.max_discount_amount);
    end if;
  else
    -- مبلغ ثابت و هر نوع ناشناخته
    v_amount := least(v_discount.value, v_eligible_subtotal);
  end if;

  v_amount := greatest(0, least(v_amount, coalesce(p_subtotal, 0)));
  return jsonb_build_object('error', null, 'amount', v_amount, 'type', v_type);
end;
$$;

-- ─── انتخاب کد (های) تخفیف برای سبد یا سفارش ───────────────────────────────

create or replace function resolve_store_discounts(
  p_requested_code text,
  p_subtotal bigint,
  p_lines jsonb,
  p_customer_id uuid,
  p_has_referral boolean,
  p_points_requested integer,
  p_delivery_method text,
  p_shipping bigint,
  p_lock boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requested text := upper(trim(coalesce(p_requested_code, '')));
  v_requested_discount discount_codes%rowtype;
  v_requested_found boolean := false;
  v_requested_eligible boolean := false;
  v_requested_applied boolean := false;
  v_requested_amount bigint := 0;
  v_requested_type text;
  v_requested_error text;
  v_requested_note text;
  v_auto_id uuid;
  v_auto discount_codes%rowtype;
  v_auto_best discount_codes%rowtype;
  v_auto_found boolean := false;
  v_auto_best_amount bigint := 0;
  v_auto_best_type text;
  v_use_requested boolean := false;
  v_use_auto boolean := false;
  v_eval jsonb;
  v_amount bigint;
  v_total bigint := 0;
  v_remaining bigint := greatest(coalesce(p_subtotal, 0), 0);
  v_discounts jsonb := '[]'::jsonb;
  v_combine_points boolean := true;
  v_combine_referral boolean := true;
  v_primary_code text;
  v_primary_type text;
begin
  if p_lock then
    perform 1 from discount_codes
      where auto_apply or (v_requested <> '' and upper(code) = v_requested)
      order by id
      for update;
  end if;

  if v_requested <> '' then
    select * into v_requested_discount from discount_codes
      where upper(code) = v_requested
      order by created_at
      limit 1;
    v_requested_found := found;
    if not v_requested_found then
      v_requested_error := 'checkout:discount_invalid';
    else
      v_eval := evaluate_store_discount(
        v_requested_discount.id, p_subtotal, p_lines, p_customer_id,
        p_has_referral, p_points_requested, p_delivery_method, p_shipping
      );
      if nullif(v_eval->>'error', '') is not null then
        v_requested_error := v_eval->>'error';
      else
        v_requested_amount := coalesce((v_eval->>'amount')::bigint, 0);
        v_requested_type := v_eval->>'type';
        v_requested_eligible := v_requested_amount > 0 or v_requested_type = 'free_delivery';
      end if;
    end if;
  end if;

  for v_auto_id in
    select id from discount_codes
      where auto_apply
        and (v_requested = '' or upper(code) <> v_requested)
      order by id
  loop
    select * into v_auto from discount_codes where id = v_auto_id;
    v_eval := evaluate_store_discount(
      v_auto.id, p_subtotal, p_lines, p_customer_id,
      p_has_referral, p_points_requested, p_delivery_method, p_shipping
    );
    if nullif(v_eval->>'error', '') is null then
      v_amount := coalesce((v_eval->>'amount')::bigint, 0);
      if (v_amount > 0 or v_eval->>'type' = 'free_delivery')
        and (not v_auto_found or v_amount > v_auto_best_amount) then
        v_auto_found := true;
        v_auto_best := v_auto;
        v_auto_best_amount := v_amount;
        v_auto_best_type := v_eval->>'type';
      end if;
    end if;
  end loop;

  if v_requested_eligible then
    if v_auto_found then
      if coalesce(v_requested_discount.stackable, false) and coalesce(v_auto_best.stackable, false) then
        v_use_requested := true;
        v_use_auto := true;
      elsif v_requested_amount >= v_auto_best_amount then
        v_use_requested := true;
      else
        v_use_auto := true;
        v_requested_note := 'checkout:discount_best_only';
      end if;
    else
      v_use_requested := true;
    end if;
  elsif v_auto_found then
    v_use_auto := true;
  end if;

  if v_use_requested then
    v_amount := least(v_requested_amount, v_remaining);
    if v_amount > 0 or v_requested_type = 'free_delivery' then
      v_requested_applied := true;
      v_discounts := v_discounts || jsonb_build_array(jsonb_build_object(
        'id', v_requested_discount.id,
        'code', v_requested_discount.code,
        'title', v_requested_discount.title,
        'type', v_requested_type,
        'amount', v_amount,
        'autoApplied', false
      ));
      v_total := v_total + v_amount;
      v_remaining := greatest(0, v_remaining - v_amount);
      v_combine_points := v_combine_points and coalesce(v_requested_discount.combine_with_points, true);
      v_combine_referral := v_combine_referral and coalesce(v_requested_discount.combine_with_referral, true);
      v_primary_code := v_requested_discount.code;
      v_primary_type := v_requested_type;
    end if;
  end if;

  if v_use_auto then
    v_amount := least(v_auto_best_amount, v_remaining);
    if v_amount > 0 or v_auto_best_type = 'free_delivery' then
      v_discounts := v_discounts || jsonb_build_array(jsonb_build_object(
        'id', v_auto_best.id,
        'code', v_auto_best.code,
        'title', v_auto_best.title,
        'type', v_auto_best_type,
        'amount', v_amount,
        'autoApplied', true
      ));
      v_total := v_total + v_amount;
      v_remaining := greatest(0, v_remaining - v_amount);
      v_combine_points := v_combine_points and coalesce(v_auto_best.combine_with_points, true);
      v_combine_referral := v_combine_referral and coalesce(v_auto_best.combine_with_referral, true);
      if v_primary_code is null then
        v_primary_code := v_auto_best.code;
        v_primary_type := v_auto_best_type;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'requestedCode', v_requested,
    'requestedError', v_requested_error,
    'requestedNote', v_requested_note,
    'requestedApplied', v_requested_applied,
    'discounts', v_discounts,
    'discountAmount', v_total,
    'primaryCode', v_primary_code,
    'primaryType', v_primary_type,
    'combineWithPoints', v_combine_points,
    'combineWithReferral', v_combine_referral
  );
end;
$$;

-- ─── ثبت سفارش با اعمال تراکنشی کد (های) تخفیف ───────────────────────────────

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

revoke all on function evaluate_store_discount(uuid, bigint, jsonb, uuid, boolean, integer, text, bigint) from public, anon, authenticated;
revoke all on function resolve_store_discounts(text, bigint, jsonb, uuid, boolean, integer, text, bigint, boolean) from public, anon, authenticated;
grant execute on function evaluate_store_discount(uuid, bigint, jsonb, uuid, boolean, integer, text, bigint) to service_role;
grant execute on function resolve_store_discounts(text, bigint, jsonb, uuid, boolean, integer, text, bigint, boolean) to service_role;

revoke all on function create_store_order_with_zone(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_zone(jsonb, jsonb, integer) to service_role;
