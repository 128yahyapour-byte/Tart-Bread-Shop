-- Gateway payment, private card-to-card receipts and per-zone cash-on-delivery.
alter table delivery_zones
  add column if not exists cash_on_delivery_enabled boolean not null default true;

alter table orders
  add column if not exists delivery_zone_id uuid references delivery_zones(id) on delete set null,
  add column if not exists payment_authority varchar(100),
  add column if not exists receipt_path text,
  add column if not exists receipt_status varchar(20),
  add column if not exists receipt_review_note text,
  add column if not exists receipt_reviewed_by uuid references admin_users(id),
  add column if not exists receipt_reviewed_at timestamptz,
  add column if not exists refund_ref varchar(255),
  add column if not exists refunded_at timestamptz;

create unique index if not exists idx_orders_payment_authority
  on orders(payment_authority) where payment_authority is not null;
create index if not exists idx_orders_receipt_status
  on orders(receipt_status) where receipt_status = 'pending';

-- باکت فقط در محیط Supabase ساخته می‌شود؛ روی Postgres ساده (Liara) رسیدها روی دیسک می‌روند.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('payment-receipts', 'payment-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  end if;
end $$;

-- Keep the existing transactional order creator while adding region selection and
-- the online-payment method. This wrapper runs in the same transaction.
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

  -- The legacy creator accepts manual methods only; switch the payment method
  -- to its supported placeholder, then store the actual method below.
  if v_method = 'online' then
    v_payload := jsonb_set(p_order, '{payment_method}', to_jsonb('card_to_card'::text), true);
  end if;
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
