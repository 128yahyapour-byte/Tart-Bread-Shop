-- ============================================================================
-- ۰۰۳۷ — مصرف کیف پول در تسویهٔ سفارش‌های خریداران عمده
-- نسخهٔ تازهٔ create_store_order_with_wholesale که پیش از بررسی سقف اعتبار،
-- کیف پول را در همان تراکنش مصرف می‌کند تا سقف اعتبار و مبلغ نهایی درست
-- محاسبه شوند و خطای هر بخش کل تراکنش را برگرداند.
-- ============================================================================

create or replace function create_store_order_with_wholesale(
  p_order jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_method text := p_order->>'payment_method';
  v_payload jsonb := p_order;
  v_customer_id uuid := nullif(p_order->>'customer_id', '')::uuid;
  v_idempotency_key uuid := nullif(p_order->>'idempotency_key', '')::uuid;
  v_terms wholesale_customer_terms%rowtype;
  v_existing orders%rowtype;
  v_existing_items jsonb;
  v_requested_items jsonb;
  v_result jsonb;
  v_order_id uuid;
  v_balance bigint := 0;
  v_total bigint := 0;
  v_wallet_requested bigint := coalesce(nullif(p_order->>'wallet_amount_to_use', '')::bigint, 0);
begin
  if v_customer_id is null then
    raise exception 'checkout:wholesale_required';
  end if;
  if v_idempotency_key is null then
    raise exception 'checkout:missing_idempotency_key';
  end if;

  select * into v_terms
    from wholesale_customer_terms
    where customer_id = v_customer_id and is_active
    for update;
  if not found then
    raise exception 'checkout:wholesale_terms_inactive';
  end if;
  if not (v_method = any(v_terms.payment_methods)) then
    raise exception 'checkout:wholesale_method_unavailable';
  end if;
  if v_method = 'wholesale_credit' and v_terms.credit_limit <= 0 then
    raise exception 'checkout:wholesale_credit_disabled';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_idempotency_key::text));
  select * into v_existing from orders where idempotency_key = v_idempotency_key for update;
  if found then
    select coalesce(jsonb_agg(jsonb_build_object('productId', product_id::text, 'qty', quantity) order by product_id), '[]'::jsonb)
      into v_existing_items from order_items where order_id = v_existing.id;
    select coalesce(jsonb_agg(jsonb_build_object('productId', (entry.value->>'productId')::uuid::text, 'qty', (entry.value->>'qty')::integer) order by (entry.value->>'productId')::uuid), '[]'::jsonb)
      into v_requested_items from jsonb_array_elements(p_items) as entry(value);
    if v_existing.customer_id is distinct from v_customer_id
      or not v_existing.is_wholesale
      or v_existing.payment_method is distinct from v_method
      or v_existing.delivery_method is distinct from p_order->>'delivery_method'
      or v_existing.delivery_zone_id is distinct from nullif(p_order->>'delivery_zone_id', '')::uuid
      or v_existing.delivery_date is distinct from nullif(p_order->>'delivery_date', '')::date
      or v_existing.delivery_time_slot is distinct from p_order->>'delivery_time_slot'
      or coalesce(v_existing.loyalty_points_redeemed, 0) is distinct from coalesce(nullif(p_order->>'loyalty_points_to_redeem', '')::integer, 0)
      or coalesce(v_existing.wallet_amount_used, 0) is distinct from v_wallet_requested
      or upper(trim(coalesce(v_existing.referral_code, ''))) is distinct from upper(trim(coalesce(p_order->>'referral_code', '')))
      or v_existing_items is distinct from v_requested_items then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return jsonb_build_object(
      'ok', true,
      'reused', true,
      'orderId', v_existing.id,
      'orderNumber', v_existing.order_number,
      'subtotal', v_existing.subtotal,
      'shippingCost', v_existing.shipping_cost,
      'discount', v_existing.discount_amount,
      'total', v_existing.total,
      'walletUsed', v_existing.wallet_amount_used
    );
  end if;

  if v_method = 'wholesale_credit' and exists (
    select 1 from orders
    where customer_id = v_customer_id and is_wholesale
      and payment_status not in ('paid', 'refunded')
      and status not in ('cancelled', 'returned')
      and wholesale_due_at < now()
  ) then
    raise exception 'checkout:wholesale_overdue';
  end if;

  select coalesce(sum(total), 0) into v_balance
    from orders
    where customer_id = v_customer_id and is_wholesale
      and payment_status not in ('paid', 'refunded')
      and status not in ('cancelled', 'returned');

  /* انتقال بانکی و اعتبار در همان تراکنش با کارت‌به‌کارت ساخته و سپس روش واقعی ثبت می‌شوند. */
  if v_method in ('bank_transfer', 'wholesale_credit') then
    v_payload := jsonb_set(p_order, '{payment_method}', to_jsonb('card_to_card'::text), true);
  end if;
  v_result := create_store_order_with_wallet(v_payload, p_items, p_jalali_year);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  v_order_id := (v_result->>'orderId')::uuid;
  select total into v_total from orders where id = v_order_id for update;

  if v_method = 'wholesale_credit' and v_balance + v_total > v_terms.credit_limit then
    raise exception 'checkout:wholesale_credit_limit';
  end if;

  update orders
    set payment_method = v_method,
        payment_gateway = case when v_method = 'online' then 'zarinpal' else null end,
        is_wholesale = true,
        wholesale_due_at = now() + make_interval(days => v_terms.payment_due_days::integer),
        wholesale_reminder_sent_at = null
    where id = v_order_id;

  return v_result;
end;
$$;

revoke all on function create_store_order_with_wholesale(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_wholesale(jsonb, jsonb, integer) to service_role;
