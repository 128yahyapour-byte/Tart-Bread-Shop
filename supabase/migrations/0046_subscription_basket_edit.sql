-- ============================================================================
-- ۰۰۴۶ — ویرایش سبد اشتراک فعال بدون لغو
-- فقط اقلام bread_subscription_items عوض می‌شوند؛ روز، دوره، بازه و روش تحویل
-- دست‌نخورده می‌مانند و سبد تازه از پیش‌نویس دورهٔ بعد اعمال می‌شود.
-- کل جایگزینی اقلام در یک تابع اتمیک انجام می‌شود و خطای میانهٔ کار همه را
-- برمی‌گرداند تا سبد نیمه‌کاره ذخیره نشود.
-- ============================================================================

create or replace function replace_bread_subscription_items(
  p_subscription uuid,
  p_customer uuid,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub bread_subscriptions%rowtype;
  v_item jsonb;
  v_product uuid;
  v_qty integer;
  v_count integer := 0;
begin
  select * into v_sub
    from bread_subscriptions
    where id = p_subscription and customer_id = p_customer
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'اشتراک پیدا نشد یا دیگر در دسترس نیست.');
  end if;
  if v_sub.status = 'cancelled' then
    return jsonb_build_object('ok', false, 'message', 'اشتراک لغو شده است؛ سبد آن قابل ویرایش نیست.');
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'message', 'حداقل یک نان برای اشتراک انتخاب کنید.');
  end if;
  if jsonb_array_length(p_items) > 50 then
    return jsonb_build_object('ok', false, 'message', 'تعداد اقلام سبد اشتراک بیش از حد مجاز است.');
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_product := nullif(v_item->>'productId', '')::uuid;
      v_qty := coalesce(nullif(v_item->>'qty', '')::integer, 0);
    exception when others then
      return jsonb_build_object('ok', false, 'message', 'یکی از اقلام سبد اشتراک معتبر نیست.');
    end;
    if v_product is null or v_qty < 1 or v_qty > 99 then
      return jsonb_build_object('ok', false, 'message', 'تعداد یکی از نان‌های سبد اشتراک معتبر نیست.');
    end if;
    v_count := v_count + 1;
  end loop;

  delete from bread_subscription_items where subscription_id = v_sub.id;
  insert into bread_subscription_items(subscription_id, product_id, qty)
  select v_sub.id, (item->>'productId')::uuid, (item->>'qty')::integer
  from jsonb_array_elements(p_items) as item;

  return jsonb_build_object('ok', true, 'itemsCount', v_count);
end;
$$;

revoke all on function replace_bread_subscription_items(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function replace_bread_subscription_items(uuid, uuid, jsonb) to service_role;
