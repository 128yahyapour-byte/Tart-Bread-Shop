-- ============================================================================
-- ۰۰۲۷ — تغییر زمان تحویل توسط مشتری پیش از شروع پخت
-- تا وقتی وضعیت سفارش «جدید» یا «تأییدشده» است، مشتری می‌تواند روز و بازهٔ
-- تحویل را عوض کند. اعتبار تاریخ، روزهای بدون تحویل و ظرفیت بازه همان‌جا و
-- اتمیک بررسی می‌شوند و یادداشت «تغییر زمان تحویل توسط مشتری» در تاریخچهٔ
-- سفارش می‌نشیند. روش تحویل (حضوری یا پیک) تغییر نمی‌کند.
-- ============================================================================

create or replace function reschedule_order_delivery(
  p_order_id uuid,
  p_delivery_date date,
  p_delivery_time_slot text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_today date := (now() at time zone 'Asia/Tehran')::date;
  v_capacity integer;
  v_reserved_count bigint;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'reschedule:not_found';
  end if;

  if v_order.status not in ('new', 'confirmed') then
    raise exception 'reschedule:status';
  end if;
  if v_order.delivery_method not in ('pickup', 'courier') then
    raise exception 'reschedule:invalid_delivery';
  end if;
  if p_delivery_time_slot not in ('صبح (۶ تا ۱۱)', 'ظهر (۱۱ تا ۱۶)', 'عصر (۱۶ تا ۲۱)') then
    raise exception 'reschedule:invalid_slot';
  end if;
  if p_delivery_date is null or p_delivery_date < v_today then
    raise exception 'reschedule:invalid_date';
  end if;

  if v_order.delivery_date = p_delivery_date and v_order.delivery_time_slot = p_delivery_time_slot then
    return jsonb_build_object(
      'ok', true,
      'unchanged', true,
      'deliveryDate', v_order.delivery_date,
      'deliveryTimeSlot', v_order.delivery_time_slot
    );
  end if;

  -- Serialize with blackout edits and other reservations for the same day/method.
  perform pg_advisory_xact_lock(hashtext(p_delivery_date::text), hashtext(v_order.delivery_method));

  if exists (
    select 1
    from delivery_blackouts
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and (closed_slots is null or p_delivery_time_slot = any(closed_slots))
  ) then
    raise exception 'reschedule:blackout';
  end if;

  select capacity into v_capacity
    from delivery_slot_capacities
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and delivery_time_slot = p_delivery_time_slot
    for update;
  if not found then
    raise exception 'reschedule:slot_unavailable';
  end if;

  select count(*) into v_reserved_count
    from orders
    where delivery_date = p_delivery_date
      and delivery_method = v_order.delivery_method
      and delivery_time_slot = p_delivery_time_slot
      and status <> 'cancelled'
      and id <> v_order.id;
  if v_reserved_count >= v_capacity then
    raise exception 'reschedule:slot_full';
  end if;

  update orders
  set delivery_date = p_delivery_date,
      delivery_time_slot = p_delivery_time_slot
  where id = v_order.id;

  insert into order_status_history(order_id, from_status, to_status, note)
  values (v_order.id, v_order.status, v_order.status, 'تغییر زمان تحویل توسط مشتری');

  return jsonb_build_object(
    'ok', true,
    'unchanged', false,
    'deliveryDate', p_delivery_date,
    'deliveryTimeSlot', p_delivery_time_slot
  );
end;
$$;

revoke all on function reschedule_order_delivery(uuid, date, text) from public, anon, authenticated;
grant execute on function reschedule_order_delivery(uuid, date, text) to service_role;
