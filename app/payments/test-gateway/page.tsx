import Link from "next/link";
import BrandMark from "@/components/system/BrandMark";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatToman } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "درگاه پرداخت آزمایشی",
  robots: { index: false, follow: false }
};

/**
 * درگاه پرداخت شبیه‌سازی‌شده برای تست سفارش‌ها بدون پذیرندهٔ واقعی زرین‌پال.
 * پرداخت موفق یا ناموفق همان مسیر بازگشت زرین‌پال را صدا می‌زند تا سفارش
 * دقیقاً مثل پرداخت واقعی پرداخت‌شده یا ناموفق شود.
 */
export default async function TestGatewayPage({ searchParams }: { searchParams: { authority?: string } }) {
  const authority = (searchParams.authority ?? "").trim();
  const supabase = getSupabaseAdmin();
  const { data: order } = supabase && authority.startsWith("TEST-")
    ? await supabase
        .from("orders")
        .select("order_number, total, payment_status")
        .eq("payment_authority", authority)
        .maybeSingle()
    : { data: null };
  const { data: topup } = !order && supabase && authority.startsWith("TEST-")
    ? await supabase
        .from("customer_wallet_topups")
        .select("amount, status")
        .eq("authority", authority)
        .maybeSingle()
    : { data: null };

  const callbackUrl = `/api/payments/zarinpal/callback?Authority=${encodeURIComponent(authority)}`;

  return (
    <div className="flex min-h-dvh flex-col bg-tart-cream">
      <header className="border-b border-tart-charcoal/5">
        <div className="mx-auto flex h-[72px] max-w-3xl items-center justify-between gap-4 px-5">
          <BrandMark />
          <span className="rounded-full bg-tart-gold/15 px-3 py-1.5 text-xs font-bold text-tart-brown">حالت آزمایشی</span>
        </div>
      </header>
      <main className="grid flex-1 place-items-center px-5 py-10">
        <div className="w-full max-w-md rounded-3xl border border-tart-charcoal/8 bg-white p-7 shadow-[0_8px_32px_rgba(26,26,26,.08)]">
          {!order && !topup ? (
            <div className="text-center">
              <p className="text-xs font-bold text-tart-red-dark">درگاه آزمایشی</p>
              <h1 className="mt-1 text-xl font-extrabold">این پرداخت پیدا نشد</h1>
              <p className="mt-3 text-sm leading-7 text-tart-muted">
                شناسهٔ پرداخت معتبر نیست یا سفارش هنوز ساخته نشده است. از صفحهٔ سفارش دوباره «ادامهٔ پرداخت آنلاین» را بزنید.
              </p>
              <Link
                href="/products"
                className="mt-6 inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
              >
                بازگشت به نان‌های تارت
              </Link>
            </div>
          ) : topup ? (
            <>
              <div className="text-center">
                <p className="text-xs font-bold text-tart-red-dark">درگاه پرداخت آزمایشی نان تارت</p>
                <h1 className="mt-1 text-2xl font-extrabold">پرداخت فرضی شارژ کیف پول</h1>
                <p className="mt-2 text-xs leading-6 text-tart-muted">
                  هیچ پولی جابه‌جا نمی‌شود؛ با انتخاب هر دکمه، نتیجهٔ شارژ روی کیف پول ثبت می‌شود.
                </p>
              </div>

              <div className="mt-6 space-y-2 rounded-2xl bg-tart-cream p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-tart-muted">مبلغ شارژ</span>
                  <strong className="font-nums text-tart-red">{formatToman(Number(topup.amount))}</strong>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-tart-muted">وضعیت شارژ</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${topup.status === "paid" ? "bg-tart-green/10 text-tart-green" : topup.status === "failed" ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-gold/15 text-tart-brown"}`}>
                    {topup.status === "paid" ? "شارژشده" : topup.status === "failed" ? "ناموفق" : "در انتظار پرداخت"}
                  </span>
                </div>
              </div>

              {topup.status === "paid" ? (
                <div className="mt-6 text-center">
                  <p className="rounded-2xl bg-tart-green/10 p-3 text-sm font-bold text-tart-green">این کیف پول قبلاً شارژ شده است.</p>
                  <Link
                    href="/account/wallet"
                    className="mt-4 inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
                  >
                    بازگشت به کیف پول
                  </Link>
                </div>
              ) : topup.status === "failed" ? (
                <div className="mt-6 text-center">
                  <p className="rounded-2xl bg-tart-red/8 p-3 text-sm font-bold text-tart-red-dark">این شارژ ناموفق ثبت شده است؛ از صفحهٔ کیف پول دوباره تلاش کنید.</p>
                  <Link
                    href="/account/wallet"
                    className="mt-4 inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
                  >
                    بازگشت به کیف پول
                  </Link>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  <a
                    href={`${callbackUrl}&Status=OK`}
                    className="flex min-h-12 w-full items-center justify-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
                  >
                    پرداخت موفق (فرضی)
                  </a>
                  <a
                    href={`${callbackUrl}&Status=NOK`}
                    className="flex min-h-12 w-full items-center justify-center rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40"
                  >
                    انصراف و بازگشت بدون پرداخت
                  </a>
                  <p className="pt-1 text-center text-[11px] leading-6 text-tart-muted">
                    با انصراف، وضعیت شارژ «ناموفق» ثبت می‌شود و می‌توانید دوباره تلاش کنید.
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="text-center">
                <p className="text-xs font-bold text-tart-red-dark">درگاه پرداخت آزمایشی نان تارت</p>
                <h1 className="mt-1 text-2xl font-extrabold">پرداخت فرضی سفارش</h1>
                <p className="mt-2 text-xs leading-6 text-tart-muted">
                  هیچ پولی جابه‌جا نمی‌شود؛ با انتخاب هر دکمه، نتیجهٔ پرداخت روی سفارش ثبت می‌شود.
                </p>
              </div>

              <div className="mt-6 space-y-2 rounded-2xl bg-tart-cream p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-tart-muted">شمارهٔ سفارش</span>
                  <strong dir="ltr" className="font-latin font-nums">{order.order_number}</strong>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-tart-muted">مبلغ قابل پرداخت</span>
                  <strong className="font-nums text-tart-red">{formatToman(order.total)}</strong>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-tart-muted">وضعیت پرداخت</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${order.payment_status === "paid" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
                    {order.payment_status === "paid" ? "پرداخت‌شده" : order.payment_status === "failed" ? "ناموفق" : "در انتظار پرداخت"}
                  </span>
                </div>
              </div>

              {order.payment_status === "paid" ? (
                <div className="mt-6 text-center">
                  <p className="rounded-2xl bg-tart-green/10 p-3 text-sm font-bold text-tart-green">این سفارش قبلاً پرداخت شده است.</p>
                  <Link
                    href={`/orders/${encodeURIComponent(order.order_number)}`}
                    className="mt-4 inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
                  >
                    دیدن پیگیری سفارش
                  </Link>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  <a
                    href={`${callbackUrl}&Status=OK`}
                    className="flex min-h-12 w-full items-center justify-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
                  >
                    پرداخت موفق (فرضی)
                  </a>
                  <a
                    href={`${callbackUrl}&Status=NOK`}
                    className="flex min-h-12 w-full items-center justify-center rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40"
                  >
                    انصراف و بازگشت بدون پرداخت
                  </a>
                  <p className="pt-1 text-center text-[11px] leading-6 text-tart-muted">
                    با انصراف، وضعیت پرداخت «ناموفق» ثبت می‌شود و می‌توانید از صفحهٔ سفارش دوباره تلاش کنید.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <footer className="border-t border-tart-charcoal/8 bg-tart-charcoal px-5 py-5 text-center text-xs text-[#cabfb0]">
        مجتمع نان تارت · کاشمر · صفحهٔ آزمایشی پرداخت
      </footer>
    </div>
  );
}
