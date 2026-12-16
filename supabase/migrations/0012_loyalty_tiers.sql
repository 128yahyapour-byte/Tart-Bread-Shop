-- ============================================================================
-- NAN TART — سطح‌های وفاداری: نقره‌ای از ۵٬۰۰۰٬۰۰۰ و طلایی از ۱۵٬۰۰۰٬۰۰۰ تومان
-- خرید خالص (پرداخت‌شده و لغونشده، بدون هزینهٔ ارسال و بدون تخفیف‌ها).
-- محاسبهٔ سطح و مقدار امتیاز فقط روی سرور انجام می‌شود.
-- ============================================================================

alter table customers
  add column if not exists loyalty_tier text not null default 'standard';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'customers_loyalty_tier_check'
  ) then
    alter table customers
      add constraint customers_loyalty_tier_check
      check (loyalty_tier in ('standard', 'silver', 'gold'));
  end if;
end $$;

-- ─── محاسبه‌های پایه ─────────────────────────────────────────────────────────

create or replace function customer_lifetime_net_spend(p_customer uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(greatest(
      coalesce(subtotal, 0) - coalesce(discount_amount, 0) - coalesce(loyalty_discount_amount, 0),
      0
    )), 0)::bigint
  from orders
  where customer_id = p_customer
    and payment_status = 'paid'
    and status <> 'cancelled';
$$;

create or replace function loyalty_tier_for_spend(p_spend bigint)
returns text
language sql
immutable
as $$
  select case
    when p_spend >= 15000000 then 'gold'
    when p_spend >= 5000000 then 'silver'
    else 'standard'
  end;
$$;

create or replace function loyalty_tier_multiplier(p_tier text)
returns numeric
language sql
immutable
as $$
  select (case p_tier when 'gold' then 1.5 when 'silver' then 1.25 else 1 end)::numeric;
$$;

create or replace function customer_loyalty_tier(p_customer uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select loyalty_tier_for_spend(customer_lifetime_net_spend(p_customer));
$$;

-- خلاصهٔ سطح برای حساب مشتری و پروفایل پنل مدیریت
create or replace function customer_loyalty_summary(p_customer uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_spend bigint;
  v_tier text;
  v_next text;
  v_target bigint;
begin
  v_spend := customer_lifetime_net_spend(p_customer);
  v_tier := loyalty_tier_for_spend(v_spend);
  v_next := case v_tier when 'standard' then 'silver' when 'silver' then 'gold' else null end;
  v_target := case v_next when 'silver' then 5000000::bigint when 'gold' then 15000000::bigint end;
  return jsonb_build_object(
    'spend', v_spend,
    'tier', v_tier,
    'multiplier', loyalty_tier_multiplier(v_tier),
    'nextTier', v_next,
    'nextThreshold', v_target,
    'remaining', case when v_target is null then 0 else greatest(v_target - v_spend, 0) end
  );
end;
$$;

-- ─── امتیاز خرید با ضریب سطح ────────────────────────────────────────────────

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
      coalesce(new.subtotal, 0) - coalesce(new.discount_amount, 0) - coalesce(new.loyalty_discount_amount, 0),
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

-- ─── هم‌گام نگه‌داشتن سطح با خریدها و لغوها ─────────────────────────────────

create or replace function refresh_customer_loyalty_tier()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_id is not null then
    update customers
      set loyalty_tier = customer_loyalty_tier(new.customer_id)
      where id = new.customer_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_refresh_loyalty_tier on orders;
create trigger trg_orders_refresh_loyalty_tier
  after update of payment_status, status on orders
  for each row execute function refresh_customer_loyalty_tier();

-- سطح مشتریان فعلی از تاریخچهٔ همان خریدها ساخته می‌شود.
update customers
  set loyalty_tier = customer_loyalty_tier(id)
  where loyalty_tier is distinct from customer_loyalty_tier(id);

revoke all on function customer_loyalty_summary(uuid) from public, anon, authenticated;
grant execute on function customer_loyalty_summary(uuid) to service_role;
