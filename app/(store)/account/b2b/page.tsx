import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import { faNumber, formatToman } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";
import {
  getB2BBuyer,
  loadB2BCatalog,
  loadRecentB2BOrders
} from "@/lib/b2b";
import { loadWholesaleConfig, type WholesaleDeliveryWindow, type WholesaleDeliveryZone } from "@/lib/bakeries";
import { b2bBuyerStatusLabel, b2bOrderStatusLabel } from "@/lib/b2b-shared";
import B2BBasket from "@/components/account/B2BBasket";

export const dynamic = "force-dynamic";
export const metadata = { title: "سبد عمده‌فروشی | نان تارت کاشمر", robots: { index: false } };

export default async function AccountB2BPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/b2b");
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return (
      <section className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-6 text-center text-sm leading-7 text-tart-muted">
        پایگاه‌داده متصل نیست؛ کمی بعد دوباره سر بزنید.
      </section>
    );
  }

  const buyer = await getB2BBuyer(supabase, session.customer.id);
  if (!buyer) {
    return (
      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 text-center shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <p className="text-xs font-bold text-tart-red-dark">خرید عمده نان</p>
        <h2 className="mt-1 text-2xl font-extrabold">هنوز خریدار عمده نشده‌اید</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-tart-muted">
          کسب‌وکارها می‌توانند با ثبت نام کسب‌وکار، شمارهٔ مجوز و نشانی، از چند نانوایی کاشمر نان با قیمت عمده سفارش دهند.
        </p>
        <Link
          href="/b2b/register"
          className="mt-4 inline-flex rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
        >
          ثبت‌نام خریدار عمده
        </Link>
      </section>
    );
  }

  if (buyer.status !== "approved") {
    return (
      <section className="space-y-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">خرید عمده نان</p>
          <h2 className="mt-1 text-2xl font-extrabold">وضعیت حساب خریدار عمده</h2>
        </div>
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <strong className="block text-base font-extrabold">{buyer.business_name}</strong>
              <p className="mt-1 text-xs text-tart-muted">
                {buyer.business_type} · مجوز {buyer.license_number}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                buyer.status === "rejected"
                  ? "bg-tart-red/10 text-tart-red-dark"
                  : "bg-tart-gold/15 text-tart-brown"
              }`}
            >
              {b2bBuyerStatusLabel(buyer.status)}
            </span>
          </div>
          <p className="mt-4 rounded-xl bg-tart-cream px-4 py-3 text-xs leading-7 text-tart-muted">
            {buyer.status === "rejected"
              ? "حساب خریدار عمدهٔ شما رد شده است؛ برای بررسی دوباره با مجتمع نان تارت تماس بگیرید: ۰۵۱-۵۵۲۵۳۵۱۰"
              : "ثبت‌نام شما انجام شده و پس از تأیید، سبد عمده‌فروشی برایتان فعال می‌شود."}
          </p>
          {buyer.status === "rejected" && (
            <Link
              href="/b2b/register"
              className="mt-4 inline-flex rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              ویرایش اطلاعات ثبت‌نام
            </Link>
          )}
        </div>
      </section>
    );
  }

  const today = tehranToday();
  let bakeries: Awaited<ReturnType<typeof loadB2BCatalog>> = [];
  try {
    bakeries = await loadB2BCatalog(supabase, today);
  } catch {
    bakeries = [];
  }
  let deliveryZones: WholesaleDeliveryZone[] = [];
  let deliveryWindows: WholesaleDeliveryWindow[] = [];
  try {
    const config = await loadWholesaleConfig();
    deliveryZones = config.deliveryZones;
    deliveryWindows = config.deliveryWindows;
  } catch {
    deliveryZones = [];
    deliveryWindows = [];
  }
  const recentOrders = await loadRecentB2BOrders(supabase, session.customer.id);

  return (
    <section className="space-y-6" aria-labelledby="b2b-basket-title">
      <div>
        <p className="text-xs font-bold text-tart-red-dark">خرید عمده نان</p>
        <h2 id="b2b-basket-title" className="mt-1 text-2xl font-extrabold">سبد عمده‌فروشی</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
          از یک یا چند نانوایی کاشمر، نان را با حداقل تعداد عمده انتخاب کنید؛ قیمت عمده و موجودی امروز را ببینید،
          روش دریافت حضوری یا ارسال با پیک را برگزینید و سفارش عمده را با کد پیگیری ثبت کنید.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tart-gold/35 bg-tart-gold/10 px-4 py-3 text-xs text-tart-brown">
        <div>
          <strong className="block">{buyer.business_name}</strong>
          <span className="mt-0.5 block text-[11px] text-tart-brown/80">
            {buyer.business_type} · مجوز {buyer.license_number} · {buyer.address}
          </span>
        </div>
        <span className="rounded-full bg-tart-green/10 px-3 py-1 font-bold text-tart-green">
          {b2bBuyerStatusLabel(buyer.status)} · {faNumber(bakeries.length)} نانوایی
        </span>
      </div>

      <B2BBasket bakeries={bakeries} buyerAddress={buyer.address} deliveryZones={deliveryZones} deliveryWindows={deliveryWindows} />

      {recentOrders.length > 0 && (
        <section aria-labelledby="b2b-recent-orders-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <div className="mb-4">
            <p className="text-xs font-bold text-tart-red-dark">پیگیری سفارش‌ها</p>
            <h3 id="b2b-recent-orders-title" className="mt-1 text-lg font-extrabold">سفارش‌های عمدهٔ اخیر</h3>
          </div>
          <ul className="divide-y divide-tart-charcoal/6">
            {recentOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <Link href={`/b2b/orders/${encodeURIComponent(order.tracking_code)}`} dir="ltr" className="font-latin font-nums font-bold text-tart-red-dark hover:underline">
                  {order.tracking_code}
                </Link>
                <span className="font-nums text-tart-muted">{formatJalali(order.created_at, true)}</span>
                <span className="rounded-full bg-tart-red/8 px-3 py-1 font-bold text-tart-red-dark">
                  {b2bOrderStatusLabel(order.status)}
                </span>
                <span className="text-tart-muted">
                  {order.delivery_method === "courier" ? "ارسال با پیک" : "دریافت حضوری"}
                </span>
                <strong className="font-nums">{formatToman(order.total)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
