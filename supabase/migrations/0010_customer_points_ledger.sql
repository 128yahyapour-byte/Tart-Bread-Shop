-- Customer points are a signed, auditable ledger with a cached balance for fast checkout.
alter table customers
  add column if not exists loyalty_points_balance integer not null default 0 check (loyalty_points_balance >= 0);

alter table orders
  add column if not exists loyalty_points_redeemed integer not null default 0 check (loyalty_points_redeemed >= 0),
  add column if not exists loyalty_discount_amount bigint not null default 0 check (loyalty_discount_amount >= 0);

create table if not exists customer_points_ledger (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete restrict,
  order_id uuid not null references orders(id) on delete restrict,
  entry_type text not null check (entry_type in ('earned', 'redeemed', 'returned')),
  points_delta integer not null check (
    (entry_type in ('earned', 'returned') and points_delta > 0)
    or (entry_type = 'redeemed' and points_delta < 0)
  ),
  description text not null,
  created_at timestamptz not null default now(),
  unique (order_id, entry_type)
);

alter table customer_points_ledger enable row level security;
create index if not exists idx_customer_points_ledger_customer_created
  on customer_points_ledger(customer_id, created_at desc);

create or replace function apply_customer_points_delta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update customers
    set loyalty_points_balance = loyalty_points_balance + new.points_delta
    where id = new.customer_id;
  if not found then
    raise exception 'loyalty:customer_unavailable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_customer_points_balance on customer_points_ledger;
create trigger trg_customer_points_balance
  after insert on customer_points_ledger
  for each row execute function apply_customer_points_delta();

create or replace function award_customer_points_on_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_points integer;
begin
  if new.payment_status = 'paid'
    and old.payment_status is distinct from 'paid'
    and new.status <> 'cancelled'
    and new.customer_id is not null then
    v_points := floor(greatest(
      coalesce(new.subtotal, 0) - coalesce(new.discount_amount, 0) - coalesce(new.loyalty_discount_amount, 0),
      0
    )::numeric / 10000)::integer;
    if v_points > 0 then
      insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description, created_at)
      values (new.customer_id, new.id, 'earned', v_points, 'امتیاز خرید پرداخت‌شده', coalesce(new.paid_at, now()))
      on conflict (order_id, entry_type) do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_award_customer_points on orders;
create trigger trg_orders_award_customer_points
  after update of payment_status on orders
  for each row execute function award_customer_points_on_payment();

create or replace function return_redeemed_points_on_cancellation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled'
    and old.status is distinct from 'cancelled'
    and new.customer_id is not null
    and coalesce(new.loyalty_points_redeemed, 0) > 0 then
    insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description)
    values (new.customer_id, new.id, 'returned', new.loyalty_points_redeemed, 'بازگشت امتیاز سفارش لغوشده')
    on conflict (order_id, entry_type) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_return_redeemed_points on orders;
create trigger trg_orders_return_redeemed_points
  after update of status on orders
  for each row execute function return_redeemed_points_on_cancellation();

-- Give existing customers credit for earlier completed payments as well.
insert into customer_points_ledger(customer_id, order_id, entry_type, points_delta, description, created_at)
select
  customer_id,
  id,
  'earned',
  floor(greatest(coalesce(subtotal, 0) - coalesce(discount_amount, 0) - coalesce(loyalty_discount_amount, 0), 0)::numeric / 10000)::integer,
  'امتیاز خرید پرداخت‌شده',
  coalesce(paid_at, created_at, now())
from orders
where payment_status = 'paid'
  and status <> 'cancelled'
  and customer_id is not null
  and floor(greatest(coalesce(subtotal, 0) - coalesce(discount_amount, 0) - coalesce(loyalty_discount_amount, 0), 0)::numeric / 10000) > 0
on conflict (order_id, entry_type) do nothing;

-- Keep the checkout RPC wrapper composable with the delivery-slot reservation RPC.
-- A failed points check raises inside the same transaction and rolls back the order.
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
  v_customer_id uuid;
  v_order_customer_id uuid;
  v_customer customers%rowtype;
  v_balance integer;
  v_subtotal bigint;
  v_promo_discount bigint;
  v_points_discount bigint;
  v_new_total bigint;
  v_adjusted_spent bigint;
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
    select customer_id, loyalty_points_redeemed
      into v_existing_customer_id, v_existing_points
      from orders where id = v_order_id;
    v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
    if v_existing_customer_id is distinct from v_customer_id
      or v_existing_points is distinct from v_requested_points then
      raise exception 'checkout:idempotency_conflict';
    end if;
    return v_result;
  end if;

  if v_requested_points = 0 then
    return v_result;
  end if;

  v_customer_id := nullif(p_order->>'customer_id', '')::uuid;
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

  v_subtotal := coalesce((v_result->>'subtotal')::bigint, 0);
  v_promo_discount := coalesce((v_result->>'discount')::bigint, 0);
  if v_requested_points > floor(greatest(v_subtotal - v_promo_discount, 0)::numeric / 100)::integer then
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

revoke all on function create_store_order_with_rewards(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function create_store_order_with_rewards(jsonb, jsonb, integer) to service_role;
