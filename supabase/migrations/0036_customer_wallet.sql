-- ============================================================================
-- ۰۰۳۶ — کیف پول مشتری با شارژ و مصرف
-- موجودی اعتباری مشتری از بازگشت وجه سفارش‌ها، پاداش معرفی و شارژ دستی مدیر
-- پر می‌شود و در تسویه (تمام یا بخشی از آن) مصرف می‌شود. دفتر
-- customer_wallet_transactions مرجع تک‌تک تراکنش‌هاست و ماندهٔ کش‌شده روی
-- customers با تریگر همان دفتر به‌روز می‌شود؛ همهٔ مصرف و شارژها در همان
-- تراکنش ثبت سفارش یا تراکنش مدیر اتمیک اجرا می‌شوند.
-- ============================================================================

alter table customers
  add column if not exists wallet_balance bigint not null default 0 check (wallet_balance >= 0);

alter table orders
  add column if not exists wallet_amount_used bigint not null default 0 check (wallet_amount_used >= 0);

create table if not exists customer_wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete restrict,
  order_id uuid references orders(id) on delete set null,
  entry_type text not null check (entry_type in ('charge', 'refund', 'redeem_return', 'referral_reward', 'redeem')),
  amount bigint not null check (
    (entry_type = 'redeem' and amount < 0)
    or (entry_type <> 'redeem' and amount > 0)
  ),
  description text not null,
  created_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (order_id, entry_type)
);

alter table customer_wallet_transactions enable row level security;
create index if not exists idx_customer_wallet_transactions_customer_created
  on customer_wallet_transactions(customer_id, created_at desc);

-- ماندهٔ کش‌شده همیشه از دفتر می‌آید؛ سرریز به منفی با چک ستون customers رد می‌شود.
create or replace function apply_customer_wallet_delta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update customers
    set wallet_balance = wallet_balance + new.amount
    where id = new.customer_id;
  if not found then
    raise exception 'wallet:customer_unavailable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customer_wallet_balance on customer_wallet_transactions;
create trigger trg_customer_wallet_balance
  after insert on customer_wallet_transactions
  for each row execute function apply_customer_wallet_delta();

-- ─── بازگشت وجه سفارش پرداخت‌شده به کیف پول ──────────────────────────────────
-- مبلغی که بیرون از کیف پول پرداخت شده با «refund» و بخش مصرف‌شدهٔ خودِ کیف پول
-- با «redeem_return» برمی‌گردد؛ قید unique(order_id, entry_type) جلوی ثبت دوبرابر
-- را می‌گیرد (مثلاً هم بازگشت زرین‌پال و هم لغو سفارش).
create or replace function return_order_value_to_wallet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_id is null then
    return new;
  end if;
  if new.payment_status = 'refunded'
    and old.payment_status is distinct from 'refunded'
    and greatest(coalesce(new.total, 0), 0) > 0 then
    insert into customer_wallet_transactions(customer_id, order_id, entry_type, amount, description, created_at)
    values (
      new.customer_id,
      new.id,
      'refund',
      greatest(coalesce(new.total, 0), 0),
      'بازگشت وجه سفارش ' || coalesce(new.order_number, ''),
      coalesce(new.refunded_at, now())
    )
    on conflict (order_id, entry_type) do nothing;
  end if;
  if new.payment_status = 'refunded'
    and old.payment_status is distinct from 'refunded'
    and coalesce(new.wallet_amount_used, 0) > 0 then
    insert into customer_wallet_transactions(customer_id, order_id, entry_type, amount, description, created_at)
    values (
      new.customer_id,
      new.id,
      'redeem_return',
      coalesce(new.wallet_amount_used, 0),
      'بازگشت مبلغ کیف پول سفارش ' || coalesce(new.order_number, ''),
      now()
    )
    on conflict (order_id, entry_type) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_return_value_to_wallet on orders;
create trigger trg_orders_return_value_to_wallet
  after update of payment_status, status on orders
  for each row execute function return_order_value_to_wallet();

-- برگشت بخش کیف پول هنگام لغو سفارش (حتی اگر هنوز پرداخت نشده باشد)
create or replace function return_wallet_on_cancellation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled'
    and old.status is distinct from 'cancelled'
    and new.customer_id is not null
    and coalesce(new.wallet_amount_used, 0) > 0 then
    insert into customer_wallet_transactions(customer_id, order_id, entry_type, amount, description)
    values (
      new.customer_id,
      new.id,
      'redeem_return',
      coalesce(new.wallet_amount_used, 0),
      'بازگشت مبلغ کیف پول سفارش لغوشده ' || coalesce(new.order_number, '')
    )
    on conflict (order_id, entry_type) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_return_wallet_on_cancel on orders;
create trigger trg_orders_return_wallet_on_cancel
  after update of status on orders
  for each row execute function return_wallet_on_cancellation();

-- ─── پاداش معرفی دوستان: از دفتر امتیازها به اعتبار کیف پول ───────────────────
alter table customer_referrals
  add column if not exists reward_amount bigint not null default 0 check (reward_amount >= 0);

create or replace function award_referral_reward_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referral customer_referrals%rowtype;
  v_reward bigint := 50000;
  v_tx_id uuid;
begin
  if new.payment_status = 'paid'
    and old.payment_status is distinct from 'paid'
    and new.status <> 'cancelled' then
    select * into v_referral from customer_referrals
      where order_id = new.id and status = 'applied'
      for update;
    if found then
      insert into customer_wallet_transactions(customer_id, order_id, entry_type, amount, description, created_at)
      values (
        v_referral.referrer_customer_id,
        new.id,
        'referral_reward',
        v_reward,
        'پاداش معرفی دوستان — سفارش ' || new.order_number,
        coalesce(new.paid_at, now())
      )
      on conflict (order_id, entry_type) do nothing
      returning id into v_tx_id;

      update customer_referrals
        set status = 'rewarded',
            reward_amount = v_reward,
            rewarded_at = coalesce(new.paid_at, now())
        where id = v_referral.id;
    end if;
  end if;
  return new;
end;
$$;

-- ─── تسویه با کیف پول: پوستهٔ اتمیک روی ثبت سفارش با امتیاز و تخفیف ───────────
create or replace function create_store_order_with_wallet(
  p_order jsonb,
  p_items jsonb,
  p_jalali_year integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet_requested bigint := coalesce(nullif(p_order->>'wallet_amount_to_use', '')::bigint, 0);
  v_result jsonb;
  v_order_id uuid;
  v_reused boolean;
  v_existing_customer_id uuid;
  v_existing_wallet bigint;
  v_customer_id uuid;
  v_order_customer_id uuid;
  v_customer customers%rowtype;
  v_balance bigint;
  v_remaining bigint;
  v_new_total bigint;
  v_adjusted_spent bigint;
begin
  if v_wallet_requested < 0 then
    raise exception 'checkout:wallet_invalid';
  end if;

  v_result := create_store_order_with_rewards(p_order, p_items, p_jalali_year);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  v_order_id := (v_result->>'orderId')::uuid;
  v_reused := coalesce((v_result->>'reused')::boolean, false);

  if v_reused then
    select customer_id, wallet_amount_used
      into v_existing_customer_id, v_existing_wallet
      from orders where id = v_order_id;
    v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
    if v_existing_customer_id is distinct from v_customer_id
      or v_existing_wallet is distinct from v_wallet_requested then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return v_result;
  end if;

  if v_wallet_requested = 0 then
    return v_result;
  end if;

  v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
  if v_customer_id is null then
    raise exception 'checkout:wallet_login_required';
  end if;
  select * into v_customer from customers where id = v_customer_id for update;
  if not found then
    raise exception 'checkout:customer_unavailable';
  end if;
  v_balance := coalesce(v_customer.wallet_balance, 0);
  if v_wallet_requested > v_balance then
    raise exception 'checkout:wallet_insufficient';
  end if;

  select customer_id into v_order_customer_id from orders where id = v_order_id for update;
  if v_order_customer_id is distinct from v_customer_id then
    raise exception 'checkout:wallet_login_required';
  end if;

  v_remaining := greatest(coalesce((v_result->>'total')::bigint, 0), 0);
  if v_wallet_requested > v_remaining then
    raise exception 'checkout:wallet_ineligible';
  end if;

  v_new_total := v_remaining - v_wallet_requested;
  v_adjusted_spent := greatest(0, coalesce(v_customer.total_spent, 0) - v_wallet_requested);

  /* اگر کیف پول تمام مبلغ را پوشش داد، سفارش بدون درگاه «پرداخت‌شده» می‌شود تا
     امتیاز خرید و پاداش معرفی هم مثل سفارش‌های پرداخت‌شده ثبت شوند. */
  update orders
    set wallet_amount_used = v_wallet_requested,
        total = v_new_total,
        payment_status = case when v_new_total = 0 then 'paid' else payment_status end,
        paid_at = case when v_new_total = 0 then coalesce(paid_at, now()) else paid_at end
    where id = v_order_id;

  update customers
    set total_spent = v_adjusted_spent,
        average_order_value = case
          when coalesce(v_customer.total_orders, 0) > 0
            then round(v_adjusted_spent::numeric / v_customer.total_orders)::bigint
          else v_adjusted_spent
        end
    where id = v_customer_id;

  insert into customer_wallet_transactions(customer_id, order_id, entry_type, amount, description)
  values (
    v_customer_id,
    v_order_id,
    'redeem',
    -v_wallet_requested,
    'مصرف کیف پول در سفارش ' || coalesce(v_result->>'orderNumber', '')
  );

  v_result := jsonb_set(v_result, '{total}', to_jsonb(v_new_total), true);
  v_result := jsonb_set(v_result, '{walletUsed}', to_jsonb(v_wallet_requested), true);
  return v_result;
end;
$$;

-- ─── اقدام مدیر: شارژ دستی و ثبت بازگشت وجه در دفتر کیف پول ──────────────────
create or replace function admin_wallet_post_transaction(
  p_customer uuid,
  p_entry_type text,
  p_amount bigint,
  p_description text,
  p_admin uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer customers%rowtype;
  v_tx_id uuid;
  v_balance bigint;
begin
  if p_entry_type not in ('charge', 'refund') then
    return jsonb_build_object('ok', false, 'message', 'نوع تراکنش معتبر نیست.');
  end if;
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('ok', false, 'message', 'مبلغ باید بزرگ‌تر از صفر باشد.');
  end if;
  select * into v_customer from customers where id = p_customer for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'مشتری پیدا نشد.');
  end if;

  insert into customer_wallet_transactions(customer_id, entry_type, amount, description, created_by)
  values (
    p_customer,
    p_entry_type,
    p_amount,
    coalesce(nullif(trim(p_description), ''),
      case p_entry_type
        when 'charge' then 'شارژ دستی کیف پول توسط مدیر'
        else 'ثبت بازگشت وجه به کیف پول توسط مدیر'
      end),
    p_admin
  )
  returning id into v_tx_id;

  select wallet_balance into v_balance from customers where id = p_customer;
  return jsonb_build_object('ok', true, 'balance', coalesce(v_balance, 0), 'transactionId', v_tx_id);
end;
$$;

revoke all on function admin_wallet_post_transaction(uuid, text, bigint, text, uuid) from public, anon, authenticated;
grant execute on function admin_wallet_post_transaction(uuid, text, bigint, text, uuid) to service_role;

revoke all on function create_store_order_with_wallet(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_wallet(jsonb, jsonb, integer) to service_role;
