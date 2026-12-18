-- ============================================================================
-- ۰۰۳۳ — سفارش‌های هفتگی خریداران عمدهٔ B2B
-- خریدار تأییدشدهٔ یک نانوایی از فهرست data/bakeries.json و سبد ثابت نان، روزهای
-- هفته و بازهٔ تحویل را یک‌بار تعریف می‌کند. برای هر روز انتخاب‌شده در دو هفتهٔ
-- پیش‌رو یک «پیش‌نویس» با مهلت تأیید/رد ساخته می‌شود، پیامک یادآوری می‌رود و
-- سرور هنگام تأیید موجودی و ظرفیت عمده‌فروشی همان روز را اتمیک بررسی می‌کند.
-- ============================================================================

create table if not exists b2b_weekly_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  business_name varchar(160) not null,
  phone varchar(20) not null,
  bakery_slug varchar(64) not null,
  bakery_name varchar(150) not null,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  delivery_time_slot text not null check (
    delivery_time_slot in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)')
  ),
  delivery_address text,
  paused_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table b2b_weekly_orders enable row level security;

drop trigger if exists trg_b2b_weekly_orders_updated on b2b_weekly_orders;
create trigger trg_b2b_weekly_orders_updated
  before update on b2b_weekly_orders
  for each row execute function set_updated_at();

-- هر خریدار در هر زمان یک سفارش هفتگی باز (فعال یا متوقف) دارد.
create unique index if not exists idx_b2b_weekly_orders_one_open
  on b2b_weekly_orders(customer_id) where status <> 'cancelled';
create index if not exists idx_b2b_weekly_orders_customer
  on b2b_weekly_orders(customer_id, created_at desc);
create index if not exists idx_b2b_weekly_orders_bakery
  on b2b_weekly_orders(bakery_slug, status);

create table if not exists b2b_weekly_order_items (
  id uuid primary key default gen_random_uuid(),
  weekly_order_id uuid not null references b2b_weekly_orders(id) on delete cascade,
  product_name varchar(120) not null,
  bread varchar(32) not null,
  qty integer not null check (qty between 1 and 100000),
  wholesale_price bigint not null check (wholesale_price >= 0),
  created_at timestamptz not null default now(),
  unique (weekly_order_id, product_name)
);

alter table b2b_weekly_order_items enable row level security;

create table if not exists b2b_weekly_order_days (
  weekly_order_id uuid not null references b2b_weekly_orders(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  created_at timestamptz not null default now(),
  primary key (weekly_order_id, weekday)
);

alter table b2b_weekly_order_days enable row level security;

create table if not exists b2b_weekly_order_drafts (
  id uuid primary key default gen_random_uuid(),
  weekly_order_id uuid not null references b2b_weekly_orders(id) on delete cascade,
  delivery_date date not null,
  weekday smallint not null check (weekday between 0 and 6),
  status text not null default 'pending' check (
    status in ('pending', 'confirmed', 'rejected', 'expired', 'cancelled')
  ),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total bigint not null default 0 check (total >= 0),
  expires_at timestamptz not null,
  reminder_sent_at timestamptz,
  confirmed_at timestamptz,
  rejected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (weekly_order_id, delivery_date)
);

alter table b2b_weekly_order_drafts enable row level security;

drop trigger if exists trg_b2b_weekly_order_drafts_updated on b2b_weekly_order_drafts;
create trigger trg_b2b_weekly_order_drafts_updated
  before update on b2b_weekly_order_drafts
  for each row execute function set_updated_at();

create index if not exists idx_b2b_weekly_order_drafts_order
  on b2b_weekly_order_drafts(weekly_order_id, delivery_date);
create index if not exists idx_b2b_weekly_order_drafts_due
  on b2b_weekly_order_drafts(delivery_date, status)
  where status = 'pending';
create index if not exists idx_b2b_weekly_order_drafts_reminder
  on b2b_weekly_order_drafts(reminder_sent_at)
  where status = 'pending';

-- ─── ساخت پیش‌نویس‌های دو هفتهٔ پیش‌رو برای یک سفارش هفتگی ────────────────────

create or replace function sync_b2b_weekly_order_drafts(
  p_weekly_order_id uuid,
  p_from date
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order b2b_weekly_orders%rowtype;
  v_items jsonb;
  v_total bigint;
  v_created integer := 0;
  v_offset integer;
  v_date date;
  v_weekday smallint;
  v_start time;
  v_expires timestamptz;
  v_draft_id uuid;
begin
  select * into v_order from b2b_weekly_orders where id = p_weekly_order_id;
  if not found or v_order.status <> 'active' then
    return 0;
  end if;

  select
    jsonb_agg(
      jsonb_build_object(
        'name', product_name,
        'bread', bread,
        'qty', qty,
        'wholesalePrice', wholesale_price
      )
      order by created_at
    ),
    coalesce(sum(qty * wholesale_price), 0)::bigint
    into v_items, v_total
    from b2b_weekly_order_items
    where weekly_order_id = p_weekly_order_id;

  if v_items is null then
    return 0;
  end if;

  v_start := case v_order.delivery_time_slot
    when 'صبح (۶ تا ۱۱)' then time '06:00'
    when 'ظهر (۱۱ تا ۱۶)' then time '11:00'
    when 'عصر (۱۶ تا ۲۱)' then time '16:00'
    else time '06:00'
  end;

  for v_offset in 0 .. 13 loop
    v_date := p_from + v_offset;
    v_weekday := (((extract(dow from v_date)::integer) + 1) % 7)::smallint;
    if not exists (
      select 1 from b2b_weekly_order_days
      where weekly_order_id = p_weekly_order_id and weekday = v_weekday
    ) then
      continue;
    end if;

    v_expires := ((v_date + v_start)::timestamp at time zone 'Asia/Tehran');
    if v_expires <= now() then
      continue;
    end if;

    v_draft_id := null;
    insert into b2b_weekly_order_drafts(
      weekly_order_id, delivery_date, weekday, status, items, total, expires_at
    ) values (
      p_weekly_order_id, v_date, v_weekday, 'pending', v_items, v_total, v_expires
    )
    on conflict (weekly_order_id, delivery_date) do nothing
    returning id into v_draft_id;

    if v_draft_id is not null then
      v_created := v_created + 1;
    end if;
  end loop;

  return v_created;
end;
$$;

-- ─── ساخت سفارش هفتگی خریدار عمده (سفارش، اقلام، روزها و پیش‌نویس‌ها) ──────────

create or replace function create_b2b_weekly_order(
  p_customer_id uuid,
  p_business_name text,
  p_phone text,
  p_bakery_slug text,
  p_bakery_name text,
  p_delivery_method text,
  p_delivery_time_slot text,
  p_delivery_address text,
  p_weekdays jsonb,
  p_items jsonb,
  p_today date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_idx integer;
  v_item jsonb;
  v_weekday integer;
  v_seen integer[] := array[]::integer[];
  v_created integer := 0;
begin
  if p_customer_id is null then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:not_approved');
  end if;
  if not exists (select 1 from customers where id = p_customer_id) then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:not_approved');
  end if;
  if p_delivery_method not in ('pickup', 'courier') then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_method');
  end if;
  if p_delivery_time_slot not in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)') then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_slot');
  end if;
  if p_delivery_method = 'courier' and length(trim(coalesce(p_delivery_address, ''))) < 10 then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:address_required');
  end if;
  if p_weekdays is null or jsonb_typeof(p_weekdays) <> 'array' or jsonb_array_length(p_weekdays) = 0 then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:days_required');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:items_required');
  end if;

  if exists (
    select 1 from b2b_weekly_orders
    where customer_id = p_customer_id and status <> 'cancelled'
  ) then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:one_open');
  end if;

  for v_idx in 0 .. jsonb_array_length(p_weekdays) - 1 loop
    v_weekday := coalesce((p_weekdays->v_idx)::integer, -1);
    if v_weekday < 0 or v_weekday > 6 then
      return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_weekday');
    end if;
    if v_weekday = any(v_seen) then
      return jsonb_build_object('ok', false, 'code', 'b2b_weekly:duplicate_day');
    end if;
    v_seen := v_seen || v_weekday;
  end loop;

  for v_idx in 0 .. jsonb_array_length(p_items) - 1 loop
    v_item := p_items->v_idx;
    if coalesce(v_item->>'name', '') = ''
      or coalesce((v_item->>'qty')::integer, 0) < 1
      or coalesce((v_item->>'qty')::integer, 0) > 100000
      or coalesce((v_item->>'wholesalePrice')::bigint, -1) < 0 then
      return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_items');
    end if;
  end loop;

  begin
    insert into b2b_weekly_orders(
      customer_id, business_name, phone, bakery_slug, bakery_name, status,
      delivery_method, delivery_time_slot, delivery_address
    ) values (
      p_customer_id, trim(p_business_name), trim(p_phone), p_bakery_slug, p_bakery_name,
      'active', p_delivery_method, p_delivery_time_slot,
      case when p_delivery_method = 'courier' then trim(coalesce(p_delivery_address, '')) else null end
    ) returning id into v_order_id;
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'code', 'b2b_weekly:one_open');
  end;

  for v_idx in 0 .. jsonb_array_length(p_items) - 1 loop
    v_item := p_items->v_idx;
    insert into b2b_weekly_order_items(
      weekly_order_id, product_name, bread, qty, wholesale_price
    ) values (
      v_order_id,
      trim(v_item->>'name'),
      coalesce(v_item->>'bread', 'other'),
      (v_item->>'qty')::integer,
      (v_item->>'wholesalePrice')::bigint
    );
  end loop;

  for v_idx in 0 .. jsonb_array_length(p_weekdays) - 1 loop
    insert into b2b_weekly_order_days(weekly_order_id, weekday)
    values (v_order_id, (p_weekdays->v_idx)::smallint)
    on conflict (weekly_order_id, weekday) do nothing;
  end loop;

  v_created := sync_b2b_weekly_order_drafts(v_order_id, p_today);

  return jsonb_build_object(
    'ok', true,
    'weeklyOrderId', v_order_id,
    'draftsCreated', v_created
  );
end;
$$;

-- ─── تأیید یا رد اتمیک پیش‌نویس یک روز با بررسی موجودی و ظرفیت ────────────────

create or replace function resolve_b2b_weekly_draft(
  p_draft_id uuid,
  p_customer_id uuid,
  p_action text,
  p_products jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_draft b2b_weekly_order_drafts%rowtype;
  v_order b2b_weekly_orders%rowtype;
  v_idx integer;
  v_item jsonb;
  v_name text;
  v_qty integer;
  v_product jsonb;
  v_stock bigint;
  v_capacity bigint;
  v_confirmed bigint;
  v_regular bigint;
  v_total_qty bigint;
  v_remaining bigint;
begin
  if p_action not in ('confirm', 'reject') then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_action');
  end if;

  select * into v_draft from b2b_weekly_order_drafts where id = p_draft_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:not_found');
  end if;
  select * into v_order from b2b_weekly_orders where id = v_draft.weekly_order_id;
  if not found or v_order.customer_id is distinct from p_customer_id then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:not_found');
  end if;

  if v_draft.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:not_pending');
  end if;
  if v_draft.expires_at <= now() then
    update b2b_weekly_order_drafts
      set status = 'expired'
      where id = v_draft.id and status = 'pending';
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:draft_expired');
  end if;

  if p_action = 'reject' then
    update b2b_weekly_order_drafts
      set status = 'rejected', rejected_at = now()
      where id = v_draft.id;
    return jsonb_build_object('ok', true, 'message', 'پیش‌نویس این روز رد شد؛ سفارش آن روز ساخته نمی‌شود.');
  end if;

  -- تأییدهای هم‌زمان برای یک نانوایی و یک روز پشت سر هم انجام می‌شوند.
  perform pg_advisory_xact_lock(hashtext('b2b_weekly:' || v_order.bakery_slug || ':' || v_draft.delivery_date::text));

  if jsonb_typeof(v_draft.items) <> 'array' or jsonb_array_length(v_draft.items) = 0 then
    return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_items');
  end if;

  for v_idx in 0 .. jsonb_array_length(v_draft.items) - 1 loop
    v_item := v_draft.items->v_idx;
    v_name := trim(coalesce(v_item->>'name', ''));
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_name = '' or v_qty < 1 then
      return jsonb_build_object('ok', false, 'code', 'b2b_weekly:invalid_items');
    end if;

    v_product := null;
    select entry.value into v_product
      from jsonb_array_elements(coalesce(p_products, '[]'::jsonb)) as entry(value)
      where entry.value->>'name' = v_name
      limit 1;
    if v_product is null then
      return jsonb_build_object(
        'ok', false,
        'code', 'b2b_weekly:product_missing',
        'productName', v_name
      );
    end if;

    v_stock := greatest(0, coalesce((v_product->>'stock')::bigint, 0));
    v_capacity := greatest(0, coalesce((v_product->>'wholesaleCapacity')::bigint, 0));

    select coalesce(sum(coalesce((line.value->>'qty')::integer, 0)), 0)
      into v_confirmed
      from b2b_weekly_order_drafts d
      join b2b_weekly_orders w on w.id = d.weekly_order_id
      cross join lateral jsonb_array_elements(d.items) as line(value)
      where w.bakery_slug = v_order.bakery_slug
        and d.delivery_date = v_draft.delivery_date
        and d.status = 'confirmed'
        and d.id <> v_draft.id
        and line.value->>'name' = v_name;

    -- سفارش‌های عمدهٔ عادی همان روز و نانوایی هم از موجودی و ظرفیت کم می‌کنند.
    select coalesce(sum(i.quantity), 0) into v_regular
      from b2b_order_items i
      join b2b_orders o on o.id = i.order_id
      where i.bakery_slug = v_order.bakery_slug
        and i.product_name = v_name
        and o.delivery_date = v_draft.delivery_date
        and o.status not in ('cancelled', 'rejected');
    v_confirmed := v_confirmed + v_regular;

    v_total_qty := v_confirmed + v_qty;
    if v_total_qty > v_stock then
      v_remaining := greatest(0, v_stock - v_confirmed);
      return jsonb_build_object(
        'ok', false,
        'code', 'b2b_weekly:stock_unavailable',
        'productName', v_name,
        'available', v_remaining
      );
    end if;
    if v_capacity > 0 and v_total_qty > v_capacity then
      v_remaining := greatest(0, v_capacity - v_confirmed);
      return jsonb_build_object(
        'ok', false,
        'code', 'b2b_weekly:capacity_full',
        'productName', v_name,
        'available', v_remaining
      );
    end if;
  end loop;

  update b2b_weekly_order_drafts
    set status = 'confirmed', confirmed_at = now()
    where id = v_draft.id and status = 'pending';

  return jsonb_build_object('ok', true, 'message', 'پیش‌نویس این روز تأیید شد؛ نانوایی آن را در برنامهٔ هفتهٔ آینده می‌بیند.');
end;
$$;

-- ─── اجرای روزانه: منقضی‌کردن، ساخت پیش‌نویس‌های تازه و یادآوری‌ها ─────────────

create or replace function run_daily_b2b_weekly_order_drafts(
  p_today date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_created integer := 0;
  v_reminders jsonb := '[]'::jsonb;
  v_order_id uuid;
  v_draft_id uuid;
  v_order b2b_weekly_orders%rowtype;
  v_draft b2b_weekly_order_drafts%rowtype;
  v_phone text;
begin
  update b2b_weekly_order_drafts
    set status = 'expired'
    where status = 'pending' and expires_at <= now();

  for v_order_id in
    select id from b2b_weekly_orders where status = 'active' order by created_at
  loop
    v_created := v_created + sync_b2b_weekly_order_drafts(v_order_id, p_today);
  end loop;

  for v_draft_id in
    select id from b2b_weekly_order_drafts
      where status = 'pending'
        and reminder_sent_at is null
        and delivery_date <= p_today + 1
        and expires_at > now()
      order by delivery_date, id
  loop
    select * into v_draft from b2b_weekly_order_drafts where id = v_draft_id;
    select * into v_order from b2b_weekly_orders where id = v_draft.weekly_order_id;
    if not found or v_order.status <> 'active' then
      continue;
    end if;
    select phone into v_phone from customers where id = v_order.customer_id;
    v_phone := coalesce(nullif(v_phone, ''), v_order.phone);
    v_reminders := v_reminders || jsonb_build_array(jsonb_build_object(
      'draftId', v_draft.id,
      'weeklyOrderId', v_order.id,
      'customerId', v_order.customer_id,
      'phone', v_phone,
      'businessName', v_order.business_name,
      'bakeryName', v_order.bakery_name,
      'deliveryDate', v_draft.delivery_date,
      'deliverySlot', v_order.delivery_time_slot,
      'expiresAt', v_draft.expires_at
    ));
  end loop;

  return jsonb_build_object('ok', true, 'created', v_created, 'reminders', v_reminders);
end;
$$;

revoke all on function sync_b2b_weekly_order_drafts(uuid, date) from public, anon, authenticated;
revoke all on function create_b2b_weekly_order(uuid, text, text, text, text, text, text, text, jsonb, jsonb, date) from public, anon, authenticated;
revoke all on function resolve_b2b_weekly_draft(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function run_daily_b2b_weekly_order_drafts(date) from public, anon, authenticated;
grant execute on function sync_b2b_weekly_order_drafts(uuid, date) to service_role;
grant execute on function create_b2b_weekly_order(uuid, text, text, text, text, text, text, text, jsonb, jsonb, date) to service_role;
grant execute on function resolve_b2b_weekly_draft(uuid, uuid, text, jsonb) to service_role;
grant execute on function run_daily_b2b_weekly_order_drafts(date) to service_role;
