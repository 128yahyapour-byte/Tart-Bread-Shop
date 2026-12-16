-- Delivery closures are stored per date and method. NULL closed_slots means
-- the whole day is closed; otherwise the listed time slots are closed.
create table if not exists delivery_blackouts (
  id uuid primary key default gen_random_uuid(),
  delivery_date date not null,
  delivery_method text not null check (delivery_method in ('pickup', 'courier')),
  closed_slots text[] check (
    closed_slots is null or (
      cardinality(closed_slots) > 0
      and closed_slots <@ array['صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)']::text[]
    )
  ),
  reason varchar(500),
  created_by uuid references admin_users(id) on delete set null,
  updated_by uuid references admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (delivery_date, delivery_method)
);

alter table delivery_blackouts enable row level security;

-- Serialize blackout edits and order creation for the same delivery date/method.
create or replace function lock_delivery_blackout_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date;
  v_method text;
begin
  if tg_op = 'DELETE' then
    v_date := old.delivery_date;
    v_method := old.delivery_method;
  else
    v_date := new.delivery_date;
    v_method := new.delivery_method;
  end if;

  perform pg_advisory_xact_lock(hashtext(v_date::text), hashtext(v_method));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function reject_closed_delivery_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.delivery_date is null or new.delivery_method is null or new.delivery_time_slot is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.delivery_date::text), hashtext(new.delivery_method));
  if exists (
    select 1
    from delivery_blackouts
    where delivery_date = new.delivery_date
      and delivery_method = new.delivery_method
      and (closed_slots is null or new.delivery_time_slot = any(closed_slots))
  ) then
    raise exception 'checkout:blackout';
  end if;
  return new;
end;
$$;

revoke all on function lock_delivery_blackout_scope() from public, anon, authenticated;
revoke all on function reject_closed_delivery_slot() from public, anon, authenticated;
grant execute on function lock_delivery_blackout_scope() to service_role;
grant execute on function reject_closed_delivery_slot() to service_role;

drop trigger if exists trg_delivery_blackouts_scope_lock on delivery_blackouts;
create trigger trg_delivery_blackouts_scope_lock
  before insert or update or delete on delivery_blackouts
  for each row execute function lock_delivery_blackout_scope();

drop trigger if exists trg_orders_reject_delivery_blackout_insert on orders;
create trigger trg_orders_reject_delivery_blackout_insert
  before insert on orders
  for each row execute function reject_closed_delivery_slot();

drop trigger if exists trg_orders_reject_delivery_blackout_update on orders;
create trigger trg_orders_reject_delivery_blackout_update
  before update of delivery_date, delivery_method, delivery_time_slot on orders
  for each row execute function reject_closed_delivery_slot();
