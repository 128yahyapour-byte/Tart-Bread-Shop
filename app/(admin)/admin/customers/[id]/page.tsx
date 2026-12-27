import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin, roleCan } from "@/lib/auth/admin";
import { hasAdminPermission } from "@/lib/auth/permissions";
import WholesaleTermsForm from "@/components/admin/WholesaleTermsForm";
import WalletAdmin from "@/components/admin/WalletAdmin";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { LOYALTY_TIER_LABELS, loyaltyMultiplierLabel, loyaltyTierForSpend, type LoyaltyTier } from "@/lib/loyalty";
import { REFERRAL_STATUS_LABELS } from "@/lib/referrals";
import CustomerActions from "@/components/admin/CustomerActions";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

export const dynamic = "force-dynamic";
export const metadata = { title: "جزئیات مشتری | پنل مدیریت نان تارت" };

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

export default async function CustomerDetailPage({ params }: { params: { id: string } }) {
  const admin = await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const { data: customer } = await supabase.from("customers").select("*").eq("id", params.id).maybeSingle();
  if (!customer) notFound();

  const [orders, addresses, pointsLedger, loyalty, referralsMade, referralUsed, wholesaleTerms, walletLedger] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_number, status, total, created_at")
      .eq("customer_id", params.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("customer_addresses").select("*").eq("customer_id", params.id),
    supabase
      .from("customer_points_ledger")
      .select("id, order_id, entry_type, points_delta, description, created_at")
      .eq("customer_id", params.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.rpc("customer_loyalty_summary", { p_customer: params.id }),
    supabase
      .from("customer_referrals")
      .select("*")
      .eq("referrer_customer_id", params.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("customer_referrals")
      .select("*")
      .eq("referred_customer_id", params.id)
      .limit(1),
    supabase
      .from("wholesale_customer_terms")
      .select("is_active, payment_methods, credit_limit, payment_due_days")
      .eq("customer_id", params.id)
      .maybeSingle(),
    supabase
      .from("customer_wallet_transactions")
      .select("id, order_id, entry_type, amount, description, created_by, created_at")
      .eq("customer_id", params.id)
      .order("created_at", { ascending: false })
      .limit(50)
  ]);

  const referralRows = referralsMade.data ?? [];
  const referredBy = (referralUsed.data ?? [])[0] ?? null;
  const relatedOrderIds = [
    ...new Set(referralRows.map((row: any) => row.order_id).filter(Boolean))
  ] as string[];
  const relatedCustomerIds = [
    ...new Set([
      ...referralRows.map((row: any) => row.referred_customer_id).filter(Boolean),
      ...(referredBy?.referrer_customer_id ? [referredBy.referrer_customer_id] : [])
    ])
  ] as string[];
  const [relatedOrdersResult, relatedCustomersResult] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_number, customer_name, customer_phone")
      .in("id", relatedOrderIds),
    supabase
      .from("customers")
      .select("id, full_name, phone")
      .in("id", relatedCustomerIds)
  ]);
  const relatedOrders = new Map<string, any>((relatedOrdersResult.data ?? []).map((order: any) => [order.id, order]));
  const relatedCustomers = new Map<string, any>((relatedCustomersResult.data ?? []).map((row: any) => [row.id, row]));
  const rewardEntriesByOrder = new Map<string, any>(
    (walletLedger.data ?? [])
      .filter((entry: any) => entry.entry_type === "referral_reward")
      .map((entry: any) => [entry.order_id, entry])
  );

  const lifetimeSpend = Number(loyalty?.data?.spend ?? customer.total_spent ?? 0);
  const tier: LoyaltyTier = (loyalty?.data?.tier as LoyaltyTier | undefined) ?? loyaltyTierForSpend(lifetimeSpend);

  const stats = [
    { label: "تعداد سفارش", value: faNumber(customer.total_orders ?? 0) },
    { label: "مجموع خرید", value: formatToman(customer.total_spent ?? 0) },
    { label: "میانگین سفارش", value: formatToman(customer.total_orders ? Math.round((customer.total_spent ?? 0) / customer.total_orders) : 0) },
    { label: "عضویت از", value: formatJalali(customer.registered_at, true) },
    { label: "امتیاز قابل‌استفاده", value: `${faNumber(customer.loyalty_points_balance ?? 0)} امتیاز` },
    { label: "کیف پول", value: formatToman(customer.wallet_balance ?? 0) },
    {
      label: "سطح وفاداری",
      value: LOYALTY_TIER_LABELS[tier],
      hint: `${loyaltyMultiplierLabel(tier)} · خرید خالص ${formatToman(lifetimeSpend, false)} تومان`
    }
  ];

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/customers" className="text-xs font-bold text-tart-red-dark">← همهٔ مشتریان</Link>
        <h1 className="mt-1 text-2xl font-extrabold">{customer.full_name}</h1>
        <p dir="ltr" className="mt-1 font-nums text-sm text-tart-muted">
          {customer.phone}
          {customer.email && ` · ${customer.email}`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <b className="block font-nums text-lg font-extrabold text-tart-red">{stat.value}</b>
            <span className="text-[11px] font-semibold text-tart-muted">{stat.label}</span>
            {stat.hint && <small className="mt-1 block text-[10px] text-tart-muted">{stat.hint}</small>}
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">سفارش‌های اخیر</h2>
            {(orders.data ?? []).length === 0 ? (
              <AdminEmptyState
                title="هنوز سفارشی ثبت نکرده است."
                description="سفارش‌های این مشتری پس از ثبت (تلفنی یا فروشگاه) این‌جا دیده می‌شوند."
                action={{ label: "ثبت سفارش تلفنی", href: "/admin/orders/phone" }}
              />
            ) : (
              <ul className="divide-y divide-tart-charcoal/6 text-sm">
                {(orders.data ?? []).map((order: any) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <Link href={`/admin/orders/${order.id}`} dir="ltr" className="font-latin text-xs font-bold text-tart-red-dark">{order.order_number}</Link>
                    <span className="rounded-full bg-tart-red/8 px-2.5 py-0.5 text-[10px] font-bold text-tart-red-dark">{statusLabels[order.status] ?? order.status}</span>
                    <span className="font-nums text-xs">{formatToman(order.total, false)}</span>
                    <span className="font-nums text-[11px] text-tart-muted">{formatJalali(order.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">کد معرفی دوستان</h2>
              <strong dir="ltr" className="rounded-full bg-tart-cream px-3 py-1 font-latin text-xs text-tart-charcoal">
                {customer.referral_code ?? "—"}
              </strong>
            </div>
            {referredBy && (
              <p className="mt-3 rounded-xl bg-tart-cream p-3 text-xs leading-6">
                این مشتری با کد «<strong dir="ltr" className="font-latin">{referredBy.code}</strong>» از طرف{" "}
                <Link href={`/admin/customers/${referredBy.referrer_customer_id}`} className="font-bold text-tart-red-dark">
                  {relatedCustomers.get(referredBy.referrer_customer_id)?.full_name ?? "مشتری معرف"}
                </Link>{" "}
                ثبت‌نام کرده است · {REFERRAL_STATUS_LABELS[referredBy.status] ?? referredBy.status}
              </p>
            )}
            <h3 className="mb-2 mt-4 text-xs font-bold text-tart-muted">دعوت‌شده‌های این کد</h3>
            {referralRows.length === 0 ? (
              <AdminEmptyState
                title="هنوز کسی از کد معرف این مشتری استفاده نکرده است."
                description="دوستان این مشتری با واردکردن کد او در ثبت‌نام یا اولین سفارش، این‌جا ثبت می‌شوند."
                action={{ label: "دیدن مشتریان", href: "/admin/customers" }}
              />
            ) : (
              <ul className="space-y-2">
                {referralRows.map((row: any) => {
                  const order = row.order_id ? relatedOrders.get(row.order_id) : null;
                  const invited = row.referred_customer_id ? relatedCustomers.get(row.referred_customer_id) : null;
                  const whoName = invited?.full_name ?? order?.customer_name ?? "مشتری بدون حساب";
                  const whoPhone = invited?.phone ?? order?.customer_phone ?? row.referred_phone ?? "";
                  const rewardEntry = order ? rewardEntriesByOrder.get(order.id) : null;
                  return (
                    <li key={row.id} className="rounded-xl bg-tart-cream p-3 text-xs leading-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong>{whoName}</strong>
                          {whoPhone && <span dir="ltr" className="mr-2 font-nums text-[10px] text-tart-muted">{whoPhone}</span>}
                          <span className="mr-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-tart-brown">
                            {REFERRAL_STATUS_LABELS[row.status] ?? row.status}
                          </span>
                        </div>
                        <time className="font-nums text-[10px] text-tart-muted">{formatJalali(row.created_at, true)}</time>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[10px] text-tart-muted">
                        {order && (
                          <Link href={`/admin/orders/${order.id}`} dir="ltr" className="font-latin font-bold text-tart-red-dark">
                            {order.order_number}
                          </Link>
                        )}
                        {row.discount_amount > 0 && <span>تخفیف: {formatToman(row.discount_amount, false)} تومان</span>}
                        {(row.reward_amount > 0 || row.reward_points > 0) && (
                          <span>پاداش کیف پول: {formatToman(row.reward_amount > 0 ? row.reward_amount : row.reward_points * 100, false)} تومان</span>
                        )}
                        {rewardEntry && (
                          <span>به کیف پول معرف واریز شد ({formatJalali(rewardEntry.created_at, true)})</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">گردش امتیازها</h2>
            {(pointsLedger.data ?? []).length === 0 ? (
              <AdminEmptyState
                title="تراکنش امتیازی برای این مشتری ثبت نشده است."
                description="امتیاز وفاداری با پرداخت سفارش‌ها و خریدهای مشتری ثبت می‌شود."
                action={{ label: "سفارش‌های این مشتری", href: `/admin/orders?q=${encodeURIComponent(String(customer.phone ?? ""))}` }}
              />
            ) : (
              <ul className="divide-y divide-tart-charcoal/6 text-sm">
                {(pointsLedger.data ?? []).map((entry: any) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <strong className="block text-xs">{entry.description}</strong>
                      <span className="text-[10px] text-tart-muted">{formatJalali(entry.created_at, true)}</span>
                      <Link href={`/admin/orders/${entry.order_id}`} className="mr-3 text-[10px] font-bold text-tart-red-dark">سفارش مرتبط</Link>
                    </div>
                    <strong dir="ltr" className={`font-nums ${entry.points_delta > 0 ? "text-tart-green" : "text-tart-red-dark"}`}>
                      {entry.points_delta > 0 ? "+" : "−"}{faNumber(Math.abs(entry.points_delta))}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
            {(pointsLedger.data ?? []).length > 0 && <p className="mt-3 text-[10px] text-tart-muted">۵۰ تراکنش اخیر امتیاز</p>}
          </div>

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">نشانی‌های ذخیره‌شده</h2>
            {(addresses.data ?? []).length === 0 ? (
              <AdminEmptyState
                title="نشانی ذخیره‌شده‌ای ندارد."
                description="مشتری می‌تواند نشانی تحویل را از حساب خود در فروشگاه ذخیره کند."
              />
            ) : (
              <ul className="space-y-2 text-sm">
                {(addresses.data ?? []).map((address: any) => (
                  <li key={address.id} className="rounded-xl bg-tart-cream p-3">
                    <strong className="text-xs">{address.title || "نشانی"}</strong>
                    <p className="text-xs leading-6">{address.full_address}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-5">
          {roleCan(admin.role, "admin") && (
            <WalletAdmin customerId={customer.id} balance={Number(customer.wallet_balance ?? 0)} />
          )}
          <CustomerActions customerId={customer.id} isBlocked={customer.is_blocked} isVip={customer.is_vip} notes={customer.notes} />
          {hasAdminPermission(admin, "wholesale.manage") && (
            <WholesaleTermsForm customerId={customer.id} initialTerms={wholesaleTerms.data ?? null} />
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">دفتر تراکنش‌های کیف پول</h2>
          <strong className="font-nums text-sm text-tart-red-dark">{formatToman(customer.wallet_balance ?? 0)} تومان</strong>
        </div>
        {(walletLedger.data ?? []).length === 0 ? (
          <AdminEmptyState
            title="هنوز تراکنشی در کیف پول این مشتری ثبت نشده است."
            description="شارژ دستی، بازگشت وجه سفارش و پاداش معرفی در این دفتر ثبت می‌شوند."
          />
        ) : (
          <ul className="divide-y divide-tart-charcoal/6 text-sm">
            {(walletLedger.data ?? []).map((entry: any) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <strong className="block text-xs">{entry.description}</strong>
                  <span className="text-[10px] text-tart-muted">
                    {formatJalali(entry.created_at, true)}
                    {entry.created_by && ` · ثبت توسط مدیر`}
                  </span>
                  {entry.order_id && (
                    <Link href={`/admin/orders/${entry.order_id}`} className="mr-3 text-[10px] font-bold text-tart-red-dark">سفارش مرتبط</Link>
                  )}
                </div>
                <strong dir="ltr" className={`font-nums ${entry.amount > 0 ? "text-tart-green" : "text-tart-red-dark"}`}>
                  {entry.amount > 0 ? "+" : "−"}{formatToman(Math.abs(Number(entry.amount)), false)}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {(walletLedger.data ?? []).length > 0 && <p className="mt-3 text-[10px] text-tart-muted">۵۰ تراکنش اخیر کیف پول</p>}
      </div>
    </div>
  );
}
