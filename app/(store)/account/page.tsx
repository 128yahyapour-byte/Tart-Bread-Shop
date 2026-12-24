import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { orderPaymentChip } from "@/lib/account-order-view";
import {
  LOYALTY_TIER_LABELS,
  loyaltyMultiplierLabel,
  loyaltyNextTier,
  loyaltyTierForSpend,
  loyaltyTierProgressPercent,
  type LoyaltyTier
} from "@/lib/loyalty";

export const dynamic = "force-dynamic";
export const metadata = { title: "حساب من" };

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

export default async function AccountPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account");
  const supabase = getSupabaseAdmin();
  const [{ data: customer }, { data: orders }, { data: loyalty }, { data: ledger }] = supabase
    ? await Promise.all([
        (async () => {
          /* تا migration کیف پول اعمال نشده باشد، بدون ستون کیف پول ادامه بده */
          const primary = await supabase.from("customers").select("loyalty_points_balance, loyalty_tier, total_spent, wallet_balance").eq("id", session!.customer.id).maybeSingle();
          if (primary.data) return primary;
          return supabase.from("customers").select("loyalty_points_balance, loyalty_tier, total_spent").eq("id", session!.customer.id).maybeSingle();
        })(),
        supabase
          .from("orders")
          .select("id, order_number, status, total, delivery_method, delivery_date, created_at, payment_method, payment_status, receipt_status")
          .eq("customer_id", session!.customer.id)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase.rpc("customer_loyalty_summary", { p_customer: session!.customer.id }),
        supabase
          .from("customer_points_ledger")
          .select("id, entry_type, points_delta, description, created_at")
          .eq("customer_id", session!.customer.id)
          .order("created_at", { ascending: false })
          .limit(10)
      ])
    : [{ data: null }, { data: [] }, { data: null }, { data: [] }];
  const pointsBalance = Number(customer?.loyalty_points_balance ?? 0);
  const walletBalance = Number(customer?.wallet_balance ?? 0);
  const recentOrders = orders ?? [];
  const ledgerEntries = ledger ?? [];

  const lifetimeSpend = Number(loyalty?.data?.spend ?? customer?.total_spent ?? 0);
  const tier: LoyaltyTier = (loyalty?.data?.tier as LoyaltyTier | undefined) ?? loyaltyTierForSpend(lifetimeSpend);
  const { nextTier, threshold, remaining } = loyaltyNextTier(lifetimeSpend);
  const progress = loyaltyTierProgressPercent(lifetimeSpend);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">خلاصهٔ حساب</h2>
        <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">شمارهٔ موبایل</span>
            <strong dir="ltr" className="font-nums">{session!.customer.phone}</strong>
          </li>
          {session!.customer.email && (
            <li className="rounded-xl bg-tart-cream p-3">
              <span className="block text-xs text-tart-muted">ایمیل</span>
              <strong dir="ltr">{session!.customer.email}</strong>
            </li>
          )}
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">تأیید شماره</span>
            <strong>{session!.customer.phone_verified ? "تأیید شده ✓" : "تأیید نشده"}</strong>
          </li>
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">رمز عبور</span>
            <strong>{session!.customer.has_password ? "تنظیم شده ✓" : "تنظیم نشده — از پروفایل بسازید"}</strong>
          </li>
          <li className="rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3">
            <span className="block text-xs text-tart-brown">امتیاز خرید</span>
            <strong className="font-nums text-tart-brown">{faNumber(pointsBalance)} امتیاز</strong>
            <small className="block text-[10px] text-tart-muted">هر امتیاز ۱۰۰ تومان تخفیف در تسویه</small>
          </li>
          <li className="rounded-xl border border-tart-red/25 bg-tart-red/5 p-3">
            <span className="block text-xs text-tart-red-dark">کیف پول</span>
            <strong className="font-nums text-tart-red-dark">{formatToman(walletBalance, false)} تومان</strong>
            <Link href="/account/wallet" className="mt-0.5 block text-[10px] font-bold text-tart-red-dark underline underline-offset-2">
              گردش و جزئیات کیف پول
            </Link>
          </li>
          <li className="rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3 sm:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs text-tart-brown">سطح وفاداری</span>
              <strong className="text-sm text-tart-brown">
                {LOYALTY_TIER_LABELS[tier]} — {loyaltyMultiplierLabel(tier)}
              </strong>
            </div>
            <p className="mt-1 font-nums text-[11px] text-tart-muted">
              خرید خالص شما: {formatToman(lifetimeSpend)}
            </p>
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-tart-charcoal/10"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="پیشرفت تا سطح بعدی"
            >
              <div className="h-full rounded-full bg-tart-gold" style={{ width: `${progress}%` }} />
            </div>
            <small className="mt-2 block text-[11px] text-tart-muted">
              {nextTier && threshold !== null
                ? `${formatToman(remaining)} خرید دیگر تا سطح ${LOYALTY_TIER_LABELS[nextTier]} (${formatToman(threshold)} خرید خالص)`
                : "به بالاترین سطح وفاداری رسیده‌اید؛ امتیاز خرید شما ۱٫۵ برابر است."}
            </small>
          </li>
        </ul>
        <Link href="/account/profile" className="mt-4 inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
          ویرایش پروفایل
        </Link>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">آخرین سفارش‌ها</h2>
          <Link href="/account/orders" className="text-xs font-bold text-tart-red-dark">همهٔ سفارش‌ها ←</Link>
        </div>
        {recentOrders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            هنوز سفارشی ثبت نکرده‌اید؛ نان‌های تارت را ببینید و اولین سفارش‌تان را ثبت کنید تا تاریخچه در همین‌جا بماند.
          </p>
        ) : (
          <ul className="divide-y divide-tart-charcoal/6">
            {recentOrders.map((order: any) => {
              const paymentChip = orderPaymentChip(order);
              return (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.order_number)}`}
                    dir="ltr"
                    className="font-latin font-nums font-bold text-tart-red-dark hover:underline"
                  >
                    {order.order_number}
                  </Link>
                  <span className="rounded-full bg-tart-red/8 px-3 py-1 text-xs font-bold text-tart-red-dark">
                    {statusLabels[order.status] ?? order.status}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${paymentChip.className}`}>
                    {paymentChip.label}
                  </span>
                  <span className="font-nums text-tart-muted">{formatJalali(order.created_at, true)}</span>
                  <strong className="font-nums">{formatToman(order.total)}</strong>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">گردش امتیازها</h2>
        {ledgerEntries.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            هنوز امتیازی در حساب شما ثبت نشده است؛ پس از پرداخت سفارش یا معرفی دوستان، امتیازها این‌جا نمایش داده می‌شوند.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-tart-charcoal/6 text-sm">
            {ledgerEntries.map((entry: any) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <strong className="block text-xs">{entry.description}</strong>
                  <span className="text-[10px] text-tart-muted">{formatJalali(entry.created_at, true)}</span>
                </div>
                <strong dir="ltr" className={`font-nums ${entry.points_delta > 0 ? "text-tart-green" : "text-tart-red-dark"}`}>
                  {entry.points_delta > 0 ? "+" : "−"}{faNumber(Math.abs(entry.points_delta))}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {ledgerEntries.length > 0 && (
          <p className="mt-3 text-[10px] text-tart-muted">۱۰ تراکنش اخیر امتیاز · هر امتیاز ۱۰۰ تومان اعتبار کیف پول</p>
        )}
      </div>
    </div>
  );
}
