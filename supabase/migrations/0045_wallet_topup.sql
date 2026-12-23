-- ============================================================================
-- ۰۰۴۵ — شارژ کیف پول مشتری با پرداخت آنلاین زرین‌پال
-- درخواست شارژ در customer_wallet_topups ثبت می‌شود، پس از تأیید درگاه با
-- تابع کامل‌کردن، تراکنش «charge» در دفتر کیف پول با به‌روزرسانی اتمیک مانده
-- درج می‌شود و هر شارژ فقط یک‌بار اعمال می‌شود.
-- ============================================================================

create table if not exists customer_wallet_topups (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  amount bigint not null check (amount between 50000 and 5000000),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  authority text unique,
  ref_id text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table customer_wallet_topups enable row level security;

create index if not exists idx_customer_wallet_topups_customer_created
  on customer_wallet_topups(customer_id, created_at desc);
create index if not exists idx_customer_wallet_topups_authority
  on customer_wallet_topups(authority) where authority is not null;

create or replace function complete_wallet_topup(
  p_authority text,
  p_ref_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_topup customer_wallet_topups%rowtype;
  v_tx_id uuid;
  v_balance bigint;
  v_ref text := nullif(trim(coalesce(p_ref_id, '')), '');
begin
  select * into v_topup
    from customer_wallet_topups
    where authority = p_authority
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'درخواست شارژ کیف پول پیدا نشد.');
  end if;

  if v_topup.status = 'paid' then
    select wallet_balance into v_balance from customers where id = v_topup.customer_id;
    return jsonb_build_object('ok', true, 'reused', true, 'balance', coalesce(v_balance, 0), 'transactionId', null);
  end if;

  if v_topup.status <> 'pending' then
    return jsonb_build_object('ok', false, 'message', 'وضعیت این شارژ دیگر در انتظار پرداخت نیست.');
  end if;

  insert into customer_wallet_transactions(customer_id, entry_type, amount, description)
  values (
    v_topup.customer_id,
    'charge',
    v_topup.amount,
    'شارژ کیف پول با پرداخت آنلاین' || coalesce(' — ' || v_ref, '')
  )
  returning id into v_tx_id;

  update customer_wallet_topups
    set status = 'paid',
        ref_id = v_ref,
        paid_at = now()
    where id = v_topup.id;

  select wallet_balance into v_balance from customers where id = v_topup.customer_id;
  return jsonb_build_object(
    'ok', true,
    'reused', false,
    'balance', coalesce(v_balance, 0),
    'transactionId', v_tx_id
  );
end;
$$;

revoke all on function complete_wallet_topup(text, text) from public, anon, authenticated;
grant execute on function complete_wallet_topup(text, text) to service_role;
