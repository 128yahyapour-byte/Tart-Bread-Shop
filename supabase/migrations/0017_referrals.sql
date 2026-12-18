-- ============================================================================
-- ۰۰۱۷ — کد معرفی دوستان
-- هر مشتری یک کد معرف شخصی دارد. مشتری جدید می‌تواند کد دوست خود را هنگام
-- ثبت‌نام یا اولین تسویه وارد کند و روی اولین سفارش تخفیف بگیرد. پس از پرداخت
-- اولین سفارش، معرف از طریق همان دفتر امتیازها اعتبار کیف پول می‌گیرد.
-- همهٔ محاسبه‌ها سمت سرور است.
-- ============================================================================

alter table customers
  add column if not exists referral_code varchar(30);

alter table orders
  add column if not exists referral_code varchar(30),
  add column if not exists referral_discount_amount bigint not null default 0
    check (referral_discount_amount >= 0);

-- اجازهٔ ثبت پاداش معرفی در دفتر امتیازهای موجود (همان جدول و تریگر موجود).
alter table customer_points_ledger
  drop constraint if exists customer_points_ledger_entry_type_check;
alter table customer_points_ledger
  add constraint customer_points_ledger_entry_type_check
  check (entry_type in ('earned', 'redeemed', 'returned', 'referral_reward'));

alter table customer_points_ledger
  drop constraint if exists customer_points_ledger_points_delta_check;
alter table customer_points_ledger
  add constraint customer_points_ledger_points_delta_check
  check (
    (entry_type in ('earned', 'returned', 'referral_reward') and points_delta > 0)
    or (entry_type = 'redeemed' and points_delta < 0)
  );

-- خرید خالص و امتیاز خرید باید تخفیف معرفی دوستان را هم کنار بگذارد.
create or replace function customer_lifetime_net_spend(p_customer uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(greatest(
      coalesce(subtotal, 0)
      - coalesce(discount_amount, 0)
      - coalesce(loyalty_discount_amount, 0)
      - coalesce(referral_discount_amount, 0),
      0
    )), 0)::bigint
  from orders
  where customer_id = p_customer
    and payment_status = 'paid'
    and status <> 'cancelled';
$$;

create or replace function award_customer_points_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier text;
  v_multiplier numeric;
  v_net bigint;
  v_points integer;
begin
  if new.payment_status = 'paid'
    and old.payment_status is distinct from 'paid'
    and new.status <> 'cancelled'
    and new.customer_id is not null then
    v_tier := customer_loyalty_tier(new.customer_id);
    v_multiplier := loyalty_tier_multiplier(v_tier);
    v_net := greatest(
      coalesce(new.subtotal, 0)
      - coalesce(new.discount_amount, 0)
      - coalesce(new.loyalty_discount_amount, 0)
      - coalesce(new.referral_discount_amount, 0),
      0
    );
    v_points := floor(v_net::numeric / 10000 * v_multiplier)::integer;
    if v_points > 0 then
      insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description, created_at)
      values (
        new.customer_id,
        new.id,
        'earned',
        v_points,
        case v_tier
          when 'gold' then 'امتیاز خرید پرداخت‌شده — سطح طلایی (۱٫۵ برابر)'
          when 'silver' then 'امتیاز خرید پرداخت‌شده — سطح نقره‌ای (۱٫۲۵ برابر)'
          else 'امتیاز خرید پرداخت‌شده'
        end,
        coalesce(new.paid_at, now())
      )
      on conflict (order_id, entry_type) do nothing;
    end if;
  end if;
  return new;
end;
$$;

-- ─── کد شخصی هر مشتری ────────────────────────────────────────────────────────

create or replace function generate_referral_code()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempt integer := 0;
begin
  loop
    v_code := '';
    for i in 1..7 loop
      v_code := v_code || substr(v_alphabet, floor(random() * length(v_alphabet))::int + 1, 1);
    end loop;
    v_attempt := v_attempt + 1;
    exit when not exists (select 1 from customers where upper(referral_code) = v_code);
    if v_attempt >= 25 then
      v_code := 'NT' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
      exit;
    end if;
  end loop;
  return v_code;
end;
$$;

do $$
declare
  v_id uuid;
begin
  for v_id in
    select id from customers where referral_code is null or trim(referral_code) = ''
  loop
    update customers set referral_code = generate_referral_code() where id = v_id;
  end loop;
end $$;

create unique index if not exists idx_customers_referral_code
  on customers (upper(referral_code)) where referral_code is not null;

alter table customers alter column referral_code set not null;

create or replace function assign_customer_referral_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.referral_code is null or trim(new.referral_code) = '' then
    new.referral_code := generate_referral_code();
  else
    new.referral_code := upper(trim(new.referral_code));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customers_referral_code on customers;
create trigger trg_customers_referral_code
  before insert or update of referral_code on customers
  for each row execute function assign_customer_referral_code();

create or replace function ensure_customer_referral_code(p_customer uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  select referral_code into v_code from customers where id = p_customer for update;
  if not found then
    raise exception 'loyalty:customer_unavailable';
  end if;
  if v_code is null or trim(v_code) = '' then
    v_code := generate_referral_code();
    update customers set referral_code = v_code where id = p_customer;
  end if;
  return v_code;
end;
$$;

-- ─── دفتر معرفی‌ها ───────────────────────────────────────────────────────────

create table if not exists customer_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_customer_id uuid not null references customers(id) on delete restrict,
  code varchar(30) not null,
  referred_customer_id uuid references customers(id) on delete cascade,
  referred_phone varchar(20),
  order_id uuid references orders(id) on delete set null,
  status varchar(20) not null default 'pending'
    check (status in ('pending', 'applied', 'rewarded', 'cancelled')),
  discount_amount bigint not null default 0 check (discount_amount >= 0),
  reward_points integer not null default 0 check (reward_points >= 0),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  rewarded_at timestamptz,
  constraint customer_referrals_no_self
    check (referred_customer_id is null or referred_customer_id <> referrer_customer_id)
);

alter table customer_referrals enable row level security;

create index if not exists idx_customer_referrals_referrer_created
  on customer_referrals(referrer_customer_id, created_at desc);

create unique index if not exists idx_customer_referrals_referred_customer
  on customer_referrals(referred_customer_id)
  where referred_customer_id is not null;

create unique index if not exists idx_customer_referrals_order
  on customer_referrals(order_id)
  where order_id is not null;

create unique index if not exists idx_customer_referrals_referred_phone
  on customer_referrals(referred_phone)
  where referred_customer_id is null and referred_phone is not null;

-- ─── بررسی کد برای نمایش در تسویه ─────────────────────────────────────────────

create or replace function preview_referral_code(
  p_code text,
  p_customer_id uuid,
  p_phone text,
  p_subtotal bigint
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer customers%rowtype;
  v_referred customers%rowtype;
  v_has_referred boolean := false;
  v_phone text := trim(coalesce(p_phone, ''));
  v_existing customer_referrals%rowtype;
  v_prior_orders integer := 0;
  v_discount bigint := 0;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'message', 'کد معرف را وارد کنید.', 'discount', 0);
  end if;

  select * into v_referrer from customers where upper(referral_code) = v_code;
  if not found or v_referrer.is_blocked then
    return jsonb_build_object('ok', false, 'message', 'این کد معرف شناخته نشد یا معتبر نیست.', 'discount', 0);
  end if;

  if p_customer_id is not null then
    select * into v_referred from customers where id = p_customer_id;
    if not found then
      return jsonb_build_object('ok', false, 'message', 'حساب مشتری در دسترس نیست؛ دوباره وارد شوید.', 'discount', 0);
    end if;
    v_has_referred := true;
    v_phone := coalesce(nullif(v_phone, ''), v_referred.phone);
  elsif v_phone <> '' then
    select * into v_referred from customers where phone = v_phone;
    if found then
      v_has_referred := true;
    end if;
  else
    return jsonb_build_object('ok', false, 'message', 'برای بررسی کد معرف، شمارهٔ موبایل را در گام اطلاعات تماس وارد کنید.', 'discount', 0);
  end if;

  if v_has_referred and v_referred.id = v_referrer.id then
    return jsonb_build_object('ok', false, 'message', 'نمی‌توانید از کد معرف خودتان استفاده کنید.', 'discount', 0);
  end if;
  if not v_has_referred and v_phone = v_referrer.phone then
    return jsonb_build_object('ok', false, 'message', 'نمی‌توانید از کد معرف خودتان استفاده کنید.', 'discount', 0);
  end if;

  if v_has_referred and v_referred.total_orders > 0 then
    return jsonb_build_object('ok', false, 'message', 'کد معرف فقط برای مشتریان جدید و اولین سفارش قابل استفاده است.', 'discount', 0);
  end if;

  if p_customer_id is not null then
    select count(*) into v_prior_orders from orders
      where customer_id = p_customer_id or customer_phone = v_phone;
  else
    select count(*) into v_prior_orders from orders
      where customer_phone = v_phone;
  end if;
  if v_prior_orders > 0 then
    return jsonb_build_object('ok', false, 'message', 'کد معرف فقط برای مشتریان جدید و اولین سفارش قابل استفاده است.', 'discount', 0);
  end if;

  if v_has_referred then
    select * into v_existing from customer_referrals
      where referred_customer_id = v_referred.id
      order by created_at desc
      limit 1;
  else
    select * into v_existing from customer_referrals
      where referred_customer_id is null and referred_phone = v_phone
      order by created_at desc
      limit 1;
  end if;

  if v_existing.id is not null and v_existing.status <> 'cancelled' then
    if v_existing.status = 'pending' then
      if upper(v_existing.code) <> v_code then
        return jsonb_build_object('ok', false, 'message', 'برای این حساب قبلاً کد معرف دیگری ثبت شده است.', 'discount', 0);
      end if;
    else
      return jsonb_build_object('ok', false, 'message', 'کد معرف قبلاً برای اولین سفارش این حساب استفاده شده است.', 'discount', 0);
    end if;
  end if;

  v_discount := least(50000::bigint, greatest(coalesce(p_subtotal, 0), 0));
  return jsonb_build_object(
    'ok', true,
    'code', v_code,
    'discount', v_discount,
    'message', 'کد معرف «' || v_code || '» پذیرفته شد؛ ' || v_discount::text || ' تومان تخفیف روی اولین سفارش.'
  );
end;
$$;

-- ─── ثبت کد هنگام ثبت‌نام مشتری جدید ─────────────────────────────────────────

create or replace function claim_referral_on_signup(
  p_customer uuid,
  p_code text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_customer customers%rowtype;
  v_referrer customers%rowtype;
  v_existing customer_referrals%rowtype;
  v_prior_orders integer := 0;
  v_referral_id uuid;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'message', 'کد معرف را وارد کنید.');
  end if;

  select * into v_customer from customers where id = p_customer for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'حساب مشتری در دسترس نیست.');
  end if;

  select * into v_referrer from customers where upper(referral_code) = v_code;
  if not found or v_referrer.is_blocked then
    return jsonb_build_object('ok', false, 'message', 'این کد معرف شناخته نشد یا معتبر نیست.');
  end if;
  if v_referrer.id = v_customer.id then
    return jsonb_build_object('ok', false, 'message', 'نمی‌توانید از کد معرف خودتان استفاده کنید.');
  end if;

  select count(*) into v_prior_orders from orders
    where customer_id = p_customer or customer_phone = v_customer.phone;
  if v_prior_orders > 0 or coalesce(v_customer.total_orders, 0) > 0 then
    return jsonb_build_object('ok', false, 'message', 'کد معرف فقط برای مشتریان جدید و اولین سفارش قابل استفاده است.');
  end if;

  select * into v_existing from customer_referrals
    where referred_customer_id = p_customer
       or (referred_customer_id is null and referred_phone = v_customer.phone)
    order by created_at desc
    limit 1
    for update;
  if v_existing.id is not null and v_existing.status <> 'cancelled' then
    if v_existing.status = 'pending' and upper(v_existing.code) = v_code then
      return jsonb_build_object('ok', true, 'message', 'کد معرف قبلاً ثبت شده است؛ تخفیف روی اولین سفارش اعمال می‌شود.');
    end if;
    return jsonb_build_object('ok', false, 'message', 'برای این حساب قبلاً کد معرف ثبت شده است.');
  end if;

  insert into customer_referrals(referrer_customer_id, code, referred_customer_id, referred_phone, status)
  values (v_referrer.id, v_code, p_customer, v_customer.phone, 'pending')
  returning id into v_referral_id;

  return jsonb_build_object('ok', true, 'message', 'کد معرف ثبت شد؛ تخفیف روی اولین سفارش اعمال می‌شود.');
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'message', 'برای این حساب قبلاً کد معرف ثبت شده است.');
end;
$$;

-- ─── اعمال کد روی اولین سفارش (داخل همان تراکنش ثبت سفارش) ────────────────────

create or replace function apply_referral_for_order(
  p_order_id uuid,
  p_customer_id uuid,
  p_phone text,
  p_code text,
  p_available bigint
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_phone text := trim(coalesce(p_phone, ''));
  v_existing customer_referrals%rowtype;
  v_referral customer_referrals%rowtype;
  v_referrer customers%rowtype;
  v_referred customers%rowtype;
  v_has_referred boolean := false;
  v_referred_id uuid;
  v_prior_orders integer := 0;
  v_discount bigint := 0;
  v_referral_id uuid;
begin
  if p_customer_id is null then
    perform pg_advisory_xact_lock(hashtext('referral:' || v_phone));
  end if;

  select * into v_existing from customer_referrals where order_id = p_order_id limit 1;
  if v_existing.id is not null then
    return jsonb_build_object(
      'ok', true,
      'code', v_existing.code,
      'discount', v_existing.discount_amount,
      'referralId', v_existing.id,
      'action', 'existing'
    );
  end if;

  if p_customer_id is not null then
    select * into v_referred from customers where id = p_customer_id;
    if not found then
      raise exception 'checkout:customer_unavailable';
    end if;
    v_has_referred := true;
  elsif v_phone <> '' then
    select * into v_referred from customers where phone = v_phone;
    if found then
      v_has_referred := true;
    end if;
  end if;

  v_referred_id := case when v_has_referred then v_referred.id else null end;
  v_phone := coalesce(nullif(v_phone, ''), v_referred.phone, '');

  if v_has_referred then
    select * into v_referral from customer_referrals
      where referred_customer_id = v_referred.id
      order by created_at desc
      limit 1
      for update;
  else
    select * into v_referral from customer_referrals
      where referred_customer_id is null and referred_phone = v_phone
      order by created_at desc
      limit 1
      for update;
  end if;

  if v_referral.id is not null then
    if v_referral.status = 'pending' then
      if v_code <> '' and v_code <> upper(v_referral.code) then
        raise exception 'checkout:referral_locked';
      end if;
      v_code := upper(v_referral.code);
    elsif v_referral.status in ('applied', 'rewarded') then
      if v_code <> '' then
        raise exception 'checkout:referral_used';
      end if;
      return jsonb_build_object('ok', true, 'code', null, 'discount', 0, 'referralId', null, 'action', 'none');
    end if;
  end if;

  if v_code = '' then
    return jsonb_build_object('ok', true, 'code', null, 'discount', 0, 'referralId', null, 'action', 'none');
  end if;

  select * into v_referrer from customers where upper(referral_code) = v_code;
  if not found or v_referrer.is_blocked then
    raise exception 'checkout:referral_invalid';
  end if;
  if (v_has_referred and v_referrer.id = v_referred.id)
    or (not v_has_referred and v_referrer.phone = v_phone) then
    raise exception 'checkout:referral_self';
  end if;

  if p_customer_id is not null then
    select count(*) into v_prior_orders from orders
      where id <> p_order_id
        and (customer_id = p_customer_id or customer_phone = v_phone);
    if v_prior_orders > 0 or (v_has_referred and coalesce(v_referred.total_orders, 0) > 1) then
      raise exception 'checkout:referral_first_order';
    end if;
  else
    select count(*) into v_prior_orders from orders
      where id <> p_order_id and customer_phone = v_phone;
    if v_prior_orders > 0 or (v_has_referred and coalesce(v_referred.total_orders, 0) > 0) then
      raise exception 'checkout:referral_first_order';
    end if;
  end if;

  v_discount := least(50000::bigint, greatest(coalesce(p_available, 0), 0));

  if v_referral.id is not null and v_referral.status = 'pending' then
    update customer_referrals
      set order_id = p_order_id,
          status = 'applied',
          discount_amount = v_discount,
          referred_customer_id = coalesce(referred_customer_id, v_referred_id),
          referred_phone = coalesce(referred_phone, nullif(v_phone, '')),
          applied_at = now()
      where id = v_referral.id
      returning id into v_referral_id;
  else
    insert into customer_referrals(
      referrer_customer_id, code, referred_customer_id, referred_phone,
      order_id, status, discount_amount, applied_at
    ) values (
      v_referrer.id, v_code, v_referred_id, nullif(v_phone, ''),
      p_order_id, 'applied', v_discount, now()
    ) returning id into v_referral_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', v_code,
    'discount', v_discount,
    'referralId', v_referral_id,
    'action', 'applied'
  );
end;
$$;

-- ─── پرداخت اولین سفارش → اعتبار کیف پول معرف در دفتر امتیازها ────────────────

create or replace function award_referral_reward_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referral customer_referrals%rowtype;
  v_points integer := 500;
  v_ledger_id uuid;
begin
  if new.payment_status = 'paid'
    and old.payment_status is distinct from 'paid'
    and new.status <> 'cancelled' then
    select * into v_referral from customer_referrals
      where order_id = new.id and status = 'applied'
      for update;
    if found then
      insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description, created_at)
      values (
        v_referral.referrer_customer_id,
        new.id,
        'referral_reward',
        v_points,
        'هدیهٔ معرفی دوستان — سفارش ' || new.order_number,
        coalesce(new.paid_at, now())
      )
      on conflict (order_id, entry_type) do nothing
      returning id into v_ledger_id;

      update customer_referrals
        set status = 'rewarded',
            reward_points = v_points,
            rewarded_at = coalesce(new.paid_at, now())
        where id = v_referral.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_award_referral_reward on orders;
create trigger trg_orders_award_referral_reward
  after update of payment_status on orders
  for each row execute function award_referral_reward_on_payment();

-- ─── تراکنش تسویه با معرفی + امتیاز ──────────────────────────────────────────

create or replace function create_store_order_with_rewards(
  p_order jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_requested_points integer := coalesce(nullif(p_order->>'loyalty_points_to_redeem', '')::integer, 0);
  v_result jsonb;
  v_order_id uuid;
  v_reused boolean;
  v_existing_customer_id uuid;
  v_existing_points integer;
  v_existing_referral_code text;
  v_customer_id uuid;
  v_order_customer_id uuid;
  v_order_phone text;
  v_customer customers%rowtype;
  v_balance integer;
  v_subtotal bigint;
  v_promo_discount bigint;
  v_referral_code text := upper(trim(coalesce(p_order->>'referral_code', '')));
  v_referral_result jsonb;
  v_referral_discount bigint := 0;
  v_applied_referral_code text;
  v_points_discount bigint;
  v_new_total bigint;
  v_adjusted_spent bigint;
  v_max_points integer;
begin
  if v_requested_points < 0 then
    raise exception 'checkout:points_invalid';
  end if;

  v_result := create_store_order_with_zone(p_order, p_items, p_jalali_year);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  v_order_id := (v_result->>'orderId')::uuid;
  v_reused := coalesce((v_result->>'reused')::boolean, false);

  if v_reused then
    select customer_id, loyalty_points_redeemed, referral_code
      into v_existing_customer_id, v_existing_points, v_existing_referral_code
      from orders where id = v_order_id;
    v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
    if v_existing_customer_id is distinct from v_customer_id
      or v_existing_points is distinct from v_requested_points
      or (
        v_referral_code <> ''
        and upper(trim(coalesce(v_existing_referral_code, ''))) is distinct from v_referral_code
      ) then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return v_result;
  end if;

  select customer_id, customer_phone into v_customer_id, v_order_phone
    from orders where id = v_order_id for update;
  v_order_phone := trim(coalesce(v_order_phone, p_order->>'customer_phone', ''));
  v_subtotal := coalesce((v_result->>'subtotal')::bigint, 0);
  v_promo_discount := coalesce((v_result->>'discount')::bigint, 0);

  v_referral_result := apply_referral_for_order(
    v_order_id,
    v_customer_id,
    v_order_phone,
    v_referral_code,
    greatest(v_subtotal - v_promo_discount, 0)
  );
  v_referral_discount := coalesce((v_referral_result->>'discount')::bigint, 0);
  v_applied_referral_code := nullif(v_referral_result->>'code', '');

  if v_referral_discount > 0 or v_applied_referral_code is not null then
    update orders
      set referral_code = v_applied_referral_code,
          referral_discount_amount = v_referral_discount,
          total = greatest(0, total - v_referral_discount)
      where id = v_order_id;

    if v_customer_id is not null and v_referral_discount > 0 then
      select * into v_customer from customers where id = v_customer_id for update;
      if found then
        v_adjusted_spent := greatest(0, coalesce(v_customer.total_spent, 0) - v_referral_discount);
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

    v_result := jsonb_set(
      v_result,
      '{total}',
      to_jsonb(greatest(0, coalesce((v_result->>'total')::bigint, 0) - v_referral_discount)),
      true
    );
    v_result := jsonb_set(v_result, '{referralDiscount}', to_jsonb(v_referral_discount), true);
    v_result := jsonb_set(v_result, '{referralCode}', to_jsonb(coalesce(v_applied_referral_code, '')), true);
  end if;

  if v_requested_points = 0 then
    return v_result;
  end if;

  if v_customer_id is null then
    raise exception 'checkout:points_login_required';
  end if;
  select * into v_customer from customers where id = v_customer_id for update;
  if not found then
    raise exception 'checkout:customer_unavailable';
  end if;
  v_balance := coalesce(v_customer.loyalty_points_balance, 0);
  if v_requested_points > v_balance then
    raise exception 'checkout:points_insufficient';
  end if;

  select customer_id into v_order_customer_id from orders where id = v_order_id for update;
  if v_order_customer_id is distinct from v_customer_id then
    raise exception 'checkout:points_login_required';
  end if;

  v_max_points := floor(
    greatest(v_subtotal - v_promo_discount - v_referral_discount, 0)::numeric / 100
  )::integer;
  if v_requested_points > v_max_points then
    raise exception 'checkout:points_ineligible';
  end if;

  v_points_discount := v_requested_points::bigint * 100;
  v_new_total := greatest(0, coalesce((v_result->>'total')::bigint, 0) - v_points_discount);
  v_adjusted_spent := greatest(0, coalesce(v_customer.total_spent, 0) - v_points_discount);

  update orders
    set loyalty_points_redeemed = v_requested_points,
        loyalty_discount_amount = v_points_discount,
        total = v_new_total
    where id = v_order_id;

  update customers
    set total_spent = v_adjusted_spent,
        average_order_value = case
          when coalesce(v_customer.total_orders, 0) > 0
            then round(v_adjusted_spent::numeric / v_customer.total_orders)::bigint
          else v_adjusted_spent
        end
    where id = v_customer_id;

  insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description)
  values (v_customer_id, v_order_id, 'redeemed', -v_requested_points, 'مصرف امتیاز در سفارش');

  v_result := jsonb_set(v_result, '{total}', to_jsonb(v_new_total), true);
  v_result := jsonb_set(v_result, '{pointsRedeemed}', to_jsonb(v_requested_points), true);
  v_result := jsonb_set(v_result, '{pointsDiscount}', to_jsonb(v_points_discount), true);
  return v_result;
end;
$$;

revoke all on function generate_referral_code() from public, anon, authenticated;
revoke all on function ensure_customer_referral_code(uuid) from public, anon, authenticated;
grant execute on function ensure_customer_referral_code(uuid) to service_role;

revoke all on function preview_referral_code(text, uuid, text, bigint) from public, anon, authenticated;
grant execute on function preview_referral_code(text, uuid, text, bigint) to service_role;

revoke all on function claim_referral_on_signup(uuid, text) from public, anon, authenticated;
grant execute on function claim_referral_on_signup(uuid, text) to service_role;

revoke all on function apply_referral_for_order(uuid, uuid, text, text, bigint) from public, anon, authenticated;
grant execute on function apply_referral_for_order(uuid, uuid, text, text, bigint) to service_role;

revoke all on function create_store_order_with_rewards(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_rewards(jsonb, jsonb, integer) to service_role;
