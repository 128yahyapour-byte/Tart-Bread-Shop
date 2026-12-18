-- ============================================================================
-- ۰۰۱۷ — اشتراک هفتگی نان
-- مشتری واردشده یک سبد نان، روز هفته و بازهٔ تحویل را به‌صورت اشتراک ذخیره
-- می‌کند؛ در روز انتخاب‌شده یک «پیش‌نویس سفارش» ساخته می‌شود تا مشتری آن را
-- تأیید یا تغییر دهد و سپس پرداخت کند. موجودی، ظرفیت بازه و کد تخفیف هنگام
-- تأیید، روی سرور و در همان مسیر تراکنشی تسویه (create_store_order_with_rewards)
-- بررسی می‌شوند. توقف اشتراک جلوی ساخت پیش‌نویس‌های تازه را می‌گیرد.
-- ============================================================================

create table if not exists bread_subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  -- روز هفته: ۰ شنبه … ۶ جمعه
  weekday smallint not null check (weekday between 0 and 6),
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  delivery_time_slot text not null check (delivery_time_slot in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)')),
  delivery_address text,
  delivery_zone_id uuid references delivery_zones(id) on delete set null,
  -- هفته‌ای که مشتری رد کرده است؛ در همان روز یک ردیف «skipped» ثبت می‌شود
  skip_next_date date,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table bread_subscriptions enable row level security;

drop trigger if exists trg_bread_subscriptions_updated on bread_subscriptions;
create trigger trg_bread_subscriptions_updated
  before update on bread_subscriptions
  for each row execute function set_updated_at();

create index if not exists idx_bread_subscriptions_customer
  on bread_subscriptions(customer_id, created_at desc);
create index if not exists idx_bread_subscriptions_due
  on bread_subscriptions(weekday) where status = 'active';

-- هر مشتری در هر زمان یک اشتراک فعال یا متوقف‌شده دارد؛ پس از لغو می‌تواند اشتراک تازه بسازد.
create unique index if not exists idx_bread_subscriptions_one_open
  on bread_subscriptions(customer_id) where status <> 'cancelled';

create table if not exists bread_subscription_items (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references bread_subscriptions(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  qty integer not null check (qty between 1 and 99),
  created_at timestamptz not null default now(),
  unique (subscription_id, product_id)
);

alter table bread_subscription_items enable row level security;

create table if not exists bread_subscription_drafts (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references bread_subscriptions(id) on delete cascade,
  delivery_date date not null,
  status text not null default 'pending' check (status in ('pending', 'ordered', 'skipped', 'cancelled')),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  order_id uuid references orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subscription_id, delivery_date)
);

alter table bread_subscription_drafts enable row level security;

drop trigger if exists trg_bread_subscription_drafts_updated on bread_subscription_drafts;
create trigger trg_bread_subscription_drafts_updated
  before update on bread_subscription_drafts
  for each row execute function set_updated_at();

create index if not exists idx_bread_subscription_drafts_order
  on bread_subscription_drafts(order_id);
create index if not exists idx_bread_subscription_drafts_created
  on bread_subscription_drafts(created_at desc);

alter table orders
  add column if not exists subscription_id uuid references bread_subscriptions(id) on delete set null;

create index if not exists idx_orders_subscription
  on orders(subscription_id) where subscription_id is not null;

-- ساخت پیش‌نویس‌های روزانه: برای هر اشتراک فعالی که روز هفته‌اش امروز است و
-- پیش‌نویسی برای امروز ندارد یک ردیف می‌سازد. هفتهٔ ردشده با وضعیت «skipped»
-- ثبت و از skip_next_date پاک می‌شود. اشتراکی که امروز ساخته شده از هفتهٔ بعد
-- شروع می‌شود و تکرار اجرا ردیف تازه نمی‌سازد (قید یکتایی).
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
  v_result jsonb := '[]'::jsonb;
begin
  -- postgres dow: یکشنبه ۰ … شنبه ۶. اشتراک: شنبه ۰ … جمعه ۶.
  v_weekday := (((extract(dow from p_today)::integer) + 1) % 7)::smallint;

  for v_sub in
    select * from bread_subscriptions
    where status = 'active'
      and weekday = v_weekday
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

    -- اگر اپ در روز هفتهٔ ردشده خاموش بوده، آن هفته دیرتر تلافی نمی‌شود.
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
        'deliveryDate', p_today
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
      'customerName', coalesce(v_customer.full_name, ''),
      'phone', coalesce(v_customer.phone, '')
    ));
  end loop;

  return v_result;
end;
$$;

revoke all on function run_daily_bread_subscription_drafts(date) from public, anon, authenticated;
grant execute on function run_daily_bread_subscription_drafts(date) to service_role;
