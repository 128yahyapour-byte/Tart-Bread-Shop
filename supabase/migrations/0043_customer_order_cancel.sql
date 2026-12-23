-- ============================================================================
-- ۰۰۴۳ — لغو سفارش توسط مشتری پیش از شروع پخت
-- مشتری عضو، سفارش خودش را تا وقتی «جدید» یا «تأییدشده» است لغو می‌کند.
-- ظرفیت بازهٔ تحویل چون در شمارش ظرفیت فقط سفارش‌های لغوشده حذف می‌شوند
-- به‌صورت خودکار آزاد می‌شود. پرداخت آنلاین موفق با همان آپدیتِ وضعیت به
-- کیف پول برمی‌گردد (تریگرهای کیف پول: refund برای مبلغ بیرونی و
-- redeem_return برای بخش مصرف‌شدهٔ خودِ کیف پول) و رسید کارت‌به‌کارت
-- در انتظار بررسی لغو می‌شود. دلیل اختیاری مشتری در سفارش ثبت می‌شود.
-- ============================================================================

create or replace function cancel_order_by_customer(
  p_order_id uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_refund_amount bigint := 0;
  v_reason text := nullif(coalesce(left(trim(coalesce(p_reason, '')), 300), ''), '');
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'cancel:not_found';
  end if;
  if v_order.customer_id is null then
    raise exception 'cancel:not_owner';
  end if;
  if v_order.status not in ('new', 'confirmed') then
    raise exception 'cancel:status';
  end if;

  -- پرداخت آنلاین موفق: بازگشت وجه به کیف پول با همان آپدیت واحد
  if v_order.payment_method = 'online' and v_order.payment_status = 'paid' then
    v_refund_amount := greatest(coalesce(v_order.total, 0), 0);
  end if;

  update orders
    set status = 'cancelled',
        cancellation_reason = v_reason,
        payment_status = case
          when v_order.payment_method = 'online' and v_order.payment_status = 'paid'
            then 'refunded'
          else payment_status
        end,
        refund_ref = case
          when v_order.payment_method = 'online' and v_order.payment_status = 'paid'
            then v_order.payment_authority
          else refund_ref
        end,
        refunded_at = case
          when v_order.payment_method = 'online' and v_order.payment_status = 'paid'
            then now()
          else refunded_at
        end,
        receipt_status = case
          when receipt_status = 'pending' and payment_status is distinct from 'paid'
            then 'rejected'
          else receipt_status
        end,
        receipt_review_note = case
          when receipt_status = 'pending' and payment_status is distinct from 'paid'
            then 'سفارش توسط مشتری لغو شد؛ رسید بررسی نشد.'
          else receipt_review_note
        end,
        receipt_reviewed_at = case
          when receipt_status = 'pending' and payment_status is distinct from 'paid'
            then now()
          else receipt_reviewed_at
        end
  where id = v_order.id;

  insert into order_status_history(order_id, from_status, to_status, note)
  values (
    v_order.id,
    v_order.status,
    'cancelled',
    case when v_reason is null then 'لغو سفارش توسط مشتری' else 'لغو سفارش توسط مشتری — ' || v_reason end
  );

  return jsonb_build_object(
    'ok', true,
    'refunded', v_refund_amount > 0,
    'refundAmount', v_refund_amount,
    'reason', v_reason
  );
end;
$$;

revoke all on function cancel_order_by_customer(uuid, text) from public, anon, authenticated;
grant execute on function cancel_order_by_customer(uuid, text) to service_role;
