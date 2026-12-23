-- ============================================================================
-- ۰۰۴۴ — اشتراک ماهانهٔ نان در کنار اشتراک هفتگی
-- هر اشتراک یا هفتگی است (روز هفته) یا ماهانه (روز ماه ۱ تا ۳۱). تابع ساخت
-- پیش‌نویس روزانه برای هر دو دوره درست کار می‌کند؛ در دورهٔ ماهانه هر ماه در
-- همان روز سفارش ساخته می‌شود و ماه‌هایی که آن روز را ندارند رد می‌شوند.
-- ============================================================================

alter table bread_subscriptions
  add column if not exists cadence text not null default 'weekly',
  add column if not exists day_of_month smallint,
  alter column weekday drop not null;

alter table bread_subscriptions drop constraint if exists bread_subscriptions_cadence_check;
alter table bread_subscriptions
  add constraint bread_subscriptions_cadence_check
  check (cadence in ('weekly', 'monthly'));

alter table bread_subscriptions drop constraint if exists bread_subscriptions_cadence_day_check;
alter table bread_subscriptions
  add constraint bread_subscriptions_cadence_day_check
  check (
    (cadence = 'weekly' and weekday is not null and day_of_month is null)
    or (cadence = 'monthly' and weekday is null and day_of_month between 1 and 31)
  );

drop index if exists idx_bread_subscriptions_due;
create index if not exists idx_bread_subscriptions_due_weekly
  on bread_subscriptions(weekday) where status = 'active' and cadence = 'weekly';
create index if not exists idx_bread_subscriptions_due_monthly
  on bread_subscriptions(day_of_month) where status = 'active' and cadence = 'monthly';

-- ساخت پیش‌نویس‌های روزانه برای هر دو دوره:
-- هفتگی: روز هفتهٔ امروز؛ ماهانه: روز ماه امروز. ماه‌های کوتاه‌تر که روز انتخابی
-- را ندارند به‌طور طبیعی در شرط day_of_month = روز امروز مطابقت نمی‌کنند و رد می‌شوند.
create or replace function run_daily_bread_subscription_drafts(p_today date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub bread_subscriptions%rowtype;
  v_customer customers%rowtype;
  v_items jsonb;
  v_draft_id uuid;
  v_status text;
  v_weekday smallint;
  v_day integer;
  v_result jsonb := '[]'::jsonb;
begin
  -- postgres dow: یکشنبه ۰ … شنبه ۶. اشتراک: شنبه ۰ … جمعه ۶.
  v_weekday := (((extract(dow from p_today)::integer) + 1) % 7)::smallint;
  v_day := extract(day from p_today)::integer;

  for v_sub in
    select * from bread_subscriptions
    where status = 'active'
      and (
        (cadence = 'weekly' and weekday = v_weekday)
        or (cadence = 'monthly' and day_of_month = v_day)
      )
      and (created_at at time zone 'Asia/Tehran')::date < p_today
    order by created_at
  loop
    select jsonb_agg(jsonb_build_object('productId', product_id, 'qty', qty) order by created_at)
      into v_items
      from bread_subscription_items
      where subscription_id = v_sub.id;
    if v_items is null then
      continue;
    end if;

    -- اگر اپ در روز دورهٔ ردشده خاموش بوده، آن دوره دیرتر تلافی نمی‌شود.
    if v_sub.skip_next_date is not null and v_sub.skip_next_date < p_today then
      update bread_subscriptions set skip_next_date = null where id = v_sub.id;
    end if;

    if v_sub.skip_next_date = p_today then
      v_status := 'skipped';
    else
      v_status := 'pending';
    end if;

    v_draft_id := null;
    insert into bread_subscription_drafts(subscription_id, delivery_date, status, items)
    values (v_sub.id, p_today, v_status, v_items)
    on conflict (subscription_id, delivery_date) do nothing
    returning id into v_draft_id;

    if v_draft_id is null then
      continue;
    end if;

    if v_status = 'skipped' then
      update bread_subscriptions set skip_next_date = null where id = v_sub.id;
      v_result := v_result || jsonb_build_array(jsonb_build_object(
        'draftId', v_draft_id,
        'subscriptionId', v_sub.id,
        'status', v_status,
        'deliveryDate', p_today,
        'cadence', v_sub.cadence
      ));
      continue;
    end if;

    select * into v_customer from customers where id = v_sub.customer_id;
    v_result := v_result || jsonb_build_array(jsonb_build_object(
      'draftId', v_draft_id,
      'subscriptionId', v_sub.id,
      'customerId', v_sub.customer_id,
      'status', v_status,
      'deliveryDate', p_today,
      'cadence', v_sub.cadence,
      'customerName', coalesce(v_customer.full_name, ''),
      'phone', coalesce(v_customer.phone, '')
    ));
  end loop;

  return v_result;
end;
$$;

revoke all on function run_daily_bread_subscription_drafts(date) from public, anon, authenticated;
grant execute on function run_daily_bread_subscription_drafts(date) to service_role;
