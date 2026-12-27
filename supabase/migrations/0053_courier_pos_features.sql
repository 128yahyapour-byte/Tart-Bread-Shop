-- ============================================================================
-- ۰۰۵۳ — تکمیل پنل پیک موتوری و صندوق فروش حضوری
-- ستون‌های تحویل/اثبات تحویل، دستمزد نقدی پیک، شیفت و محدودهٔ پیک،
-- جدول تحویل نقد پیک به صندوق، شیفت‌های صندوق حضوری و توابع تراکنشی
-- ثبت/ابطال فروش حضوری. همهٔ دستورها idempotent هستند.
-- ============================================================================

-- ─── پنل پیک: اثبات تحویل، تحویل ناموفق و تسویهٔ نقد ────────────────────────
alter table orders
  add column if not exists delivery_recipient_name text,
  add column if not exists delivery_proof_path text,
  add column if not exists delivery_proof_note text,
  add column if not exists delivery_failed_reason text,
  add column if not exists delivery_failed_at timestamptz,
  add column if not exists courier_cash_handover_id uuid;

alter table delivery_persons
  add column if not exists work_days jsonb,
  add column if not exists shift_start time,
  add column if not exists shift_end time,
  add column if not exists zone_ids jsonb not null default '[]'::jsonb,
  add column if not exists max_concurrent integer not null default 3,
  add column if not exists last_seen_at timestamptz;

create table if not exists courier_cash_handovers (
  id uuid primary key default gen_random_uuid(),
  courier_id uuid not null references delivery_persons(id) on delete restrict,
  amount bigint not null check (amount >= 0),
  counted_amount bigint not null check (counted_amount >= 0),
  difference bigint not null,
  order_count integer not null check (order_count > 0),
  order_ids jsonb not null default '[]'::jsonb,
  note text,
  status varchar(20) not null default 'pending' check (status in ('pending', 'confirmed')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references admin_users(id),
  admin_note text,
  constraint courier_cash_handovers_difference_check check (difference = counted_amount - amount)
);
create index if not exists idx_courier_cash_handovers_courier on courier_cash_handovers(courier_id, created_at desc);
create index if not exists idx_courier_cash_handovers_status on courier_cash_handovers(status, created_at desc);
create index if not exists idx_orders_courier_cash_pending
  on orders(delivery_person_id, courier_cash_handover_id)
  where payment_method = 'cash_on_delivery';

-- ─── صندوق فروش حضوری ───────────────────────────────────────────────────────
alter table orders
  add column if not exists pos_shift_id uuid,
  add column if not exists pos_void_reason text,
  add column if not exists pos_voided_at timestamptz,
  add column if not exists pos_voided_by uuid references admin_users(id);

create table if not exists pos_shifts (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid references admin_users(id),
  opened_at timestamptz not null default now(),
  opening_cash bigint not null default 0 check (opening_cash >= 0),
  closed_at timestamptz,
  closed_by uuid references admin_users(id),
  counted_cash bigint,
  expected_cash bigint,
  difference bigint,
  note text,
  reopened_by uuid references admin_users(id),
  reopened_at timestamptz,
  reopen_note text
);
create index if not exists idx_pos_shifts_open on pos_shifts(opened_at desc) where closed_at is null;
create index if not exists idx_orders_pos_shift on orders(pos_shift_id) where pos_shift_id is not null;

-- ثبت اتمیک فروش حضوری: بررسی مجدد قیمت، موجودی روزانه، حداقل/حداکثر و شیفت باز
create or replace function create_pos_sale(
  p_payload jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift pos_shifts%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_prefix text;
  v_counter bigint;
  v_item jsonb;
  v_product products%rowtype;
  v_qty integer;
  v_unit_price bigint;
  v_custom_price bigint;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_discount bigint := 0;
  v_total bigint := 0;
  v_lines jsonb := '[]'::jsonb;
  v_image text;
  v_method text := coalesce(nullif(trim(p_payload->>'payment_method'), ''), 'cash_on_delivery');
  v_payment_status text := coalesce(nullif(trim(p_payload->>'payment_status'), ''), 'paid');
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_remaining integer;
  v_discount_id uuid := nullif(trim(coalesce(p_payload->>'discount_id', '')), '')::uuid;
  v_discount_code text := nullif(upper(trim(coalesce(p_payload->>'discount_code', ''))), '');
  v_customer_name text := coalesce(nullif(trim(p_payload->>'customer_name'), ''), 'مشتری حضوری');
  v_customer_phone text := coalesce(trim(p_payload->>'customer_phone'), '');
  v_created_at timestamptz := now();
begin
  if p_payload is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'message', 'سبد فروش حضوری خالی است؛ حداقل یک نان انتخاب کنید.');
  end if;
  if p_jalali_year < 1300 or p_jalali_year > 1600 then
    return jsonb_build_object('ok', false, 'message', 'سال جلالی معتبر نیست.');
  end if;
  if v_method not in ('cash_on_delivery', 'card_to_card', 'online') then
    return jsonb_build_object('ok', false, 'message', 'روش پرداخت فروش حضوری معتبر نیست.');
  end if;
  if v_payment_status not in ('paid', 'pending') then
    return jsonb_build_object('ok', false, 'message', 'وضعیت پرداخت معتبر نیست.');
  end if;

  select * into v_shift from pos_shifts where closed_at is null order by opened_at desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'شیفت صندوق باز نیست؛ ابتدا صندوق را باز کنید.');
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) as entry(value)
    group by entry.value->>'productId' having count(*) > 1
  ) then
    return jsonb_build_object('ok', false, 'message', 'هر نان فقط یک بار در سبد فروش حضوری می‌آید.');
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

  for v_item in
    select entry.value
    from jsonb_array_elements(p_items) as entry(value)
    order by entry.value->>'productId'
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty < 1 or v_qty > 99 then
      return jsonb_build_object('ok', false, 'message', 'تعداد یکی از نان‌ها معتبر نیست.');
    end if;
    select * into v_product from products where id = (v_item->>'productId')::uuid;
    if not found or not v_product.is_active then
      return jsonb_build_object('ok', false, 'message', 'یکی از نان‌های انتخاب‌شده دیگر فعال نیست؛ سبد را به‌روز کنید.');
    end if;
    if not v_product.is_available_today then
      return jsonb_build_object('ok', false, 'message', 'نان «' || v_product.name || '» امروز پخت نمی‌شود.');
    end if;
    if v_qty < coalesce(v_product.min_order_qty, 1) or v_qty > coalesce(v_product.max_order_qty, 99) then
      return jsonb_build_object(
        'ok', false,
        'message', 'تعداد «' || v_product.name || '» باید بین ' || coalesce(v_product.min_order_qty, 1)::text || ' تا ' || coalesce(v_product.max_order_qty, 99)::text || ' عدد باشد.'
      );
    end if;
    if coalesce(v_product.daily_stock, 0) > 0
      and coalesce(v_product.daily_stock_used, 0) + v_qty > v_product.daily_stock then
      v_remaining := greatest(coalesce(v_product.daily_stock, 0) - coalesce(v_product.daily_stock_used, 0), 0);
      return jsonb_build_object(
        'ok', false,
        'message', 'موجودی «' || v_product.name || '» برای این تعداد کافی نیست؛ ' || v_remaining::text || ' عدد باقی مانده است.'
      );
    end if;

    v_custom_price := nullif(v_item->>'customPrice', '')::bigint;
    if coalesce(v_product.price, 0) > 0 then
      v_unit_price := v_product.price;
    else
      if v_custom_price is null or v_custom_price < 1000 or v_custom_price > 100000000 then
        return jsonb_build_object('ok', false, 'message', 'برای «' || v_product.name || '» قیمت روز را وارد کنید (حداقل ۱٬۰۰۰ تومان).');
      end if;
      v_unit_price := v_custom_price;
    end if;

    v_line_total := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    select url into v_image from product_images
      where product_id = v_product.id
      order by is_cover desc, sort_order, created_at
      limit 1;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'slug', v_product.slug,
      'image', v_image,
      'weight', v_product.weight_grams,
      'healthId', v_product.health_id,
      'unitPrice', v_unit_price,
      'qty', v_qty,
      'lineTotal', v_line_total
    ));
  end loop;

  v_discount := greatest(coalesce((p_payload->>'discount_amount')::bigint, 0), 0);
  if v_discount > v_subtotal then
    v_discount := v_subtotal;
  end if;
  v_total := greatest(v_subtotal - v_discount, 0);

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
    order_number, idempotency_key, customer_name, customer_phone,
    delivery_city, delivery_method, delivery_time_slot, delivery_date, delivery_notes,
    payment_method, payment_status, paid_at, status, subtotal, shipping_cost,
    discount_amount, discount_code, total, source, pos_shift_id, created_at,
    delivered_at, payment_ref
  ) values (
    v_order_number, nullif(trim(coalesce(p_payload->>'idempotency_key', '')), '')::uuid,
    v_customer_name, v_customer_phone,
    'کاشمر', 'pickup', 'فروش حضوری', v_today, nullif(trim(coalesce(p_payload->>'note', '')), ''),
    v_method, v_payment_status, case when v_payment_status = 'paid' then v_created_at else null end,
    'delivered', v_subtotal, 0, v_discount, v_discount_code, v_total, 'pos', v_shift.id, v_created_at,
    v_created_at, case when v_method = 'cash_on_delivery' then 'نقد فروش حضوری' else 'کارت فروش حضوری' end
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
  values (v_order_id, null, 'delivered', 'ثبت فروش حضوری در صندوق');

  if v_discount_id is not null and v_discount > 0 then
    insert into discount_usage(discount_id, order_id, customer_id, discount_amount)
    values (v_discount_id, v_order_id, null, v_discount);
    update discount_codes set used_count = coalesce(used_count, 0) + 1 where id = v_discount_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'orderId', v_order_id,
    'orderNumber', v_order_number,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'total', v_total,
    'paymentStatus', v_payment_status,
    'createdAt', v_created_at
  );
end;
$$;

-- ابطال/مرجوعی فروش حضوری: برگرداندن موجودی امروز و ثبت دلیل
create or replace function void_pos_sale(
  p_order_id uuid,
  p_admin_id uuid,
  p_reason text,
  p_kind text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_item record;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_order_date date;
  v_status text;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if p_kind not in ('cancel', 'return') then
    return jsonb_build_object('ok', false, 'message', 'نوع ابطال یا مرجوعی معتبر نیست.');
  end if;
  if length(v_reason) < 2 then
    return jsonb_build_object('ok', false, 'message', 'دلیل ابطال یا مرجوعی را بنویسید.');
  end if;
  select * into v_order from orders where id = p_order_id for update;
  if not found or v_order.source <> 'pos' then
    return jsonb_build_object('ok', false, 'message', 'فروش حضوری موردنظر پیدا نشد.');
  end if;
  if v_order.status in ('cancelled', 'returned') then
    return jsonb_build_object('ok', false, 'message', 'این فروش قبلاً ابطال یا مرجوع شده است.');
  end if;

  v_status := case when p_kind = 'return' then 'returned' else 'cancelled' end;
  v_order_date := (v_order.created_at at time zone 'Asia/Tehran')::date;

  insert into order_status_history(order_id, from_status, to_status, changed_by, note)
  values (v_order.id, v_order.status, v_status, p_admin_id,
    case when p_kind = 'return' then 'مرجوعی فروش حضوری: ' || v_reason else 'ابطال فروش حضوری: ' || v_reason end);

  for v_item in
    select product_id, quantity from order_items where order_id = v_order.id and product_id is not null
  loop
    update products
    set sold_count = greatest(coalesce(sold_count, 0) - coalesce(v_item.quantity, 0), 0),
        daily_stock_used = case
          when v_order_date = v_today and coalesce(daily_stock, 0) > 0
            then greatest(coalesce(daily_stock_used, 0) - coalesce(v_item.quantity, 0), 0)
          else daily_stock_used
        end
    where id = v_item.product_id;
  end loop;

  if v_order.discount_code is not null then
    update discount_codes
    set used_count = greatest(coalesce(used_count, 0) - 1, 0)
    where code = upper(v_order.discount_code);
  end if;

  update orders
  set status = v_status,
      payment_status = 'refunded',
      cancellation_reason = v_reason,
      pos_void_reason = v_reason,
      pos_voided_at = now(),
      pos_voided_by = p_admin_id,
      cancelled_by = p_admin_id,
      cancelled_at = now()
  where id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'status', v_status,
    'orderNumber', v_order.order_number,
    'refundedAmount', v_order.total,
    'paymentMethod', v_order.payment_method
  );
end;
$$;

revoke all on function create_pos_sale(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_pos_sale(jsonb, jsonb, integer) to service_role;
revoke all on function void_pos_sale(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function void_pos_sale(uuid, uuid, text, text) to service_role;
