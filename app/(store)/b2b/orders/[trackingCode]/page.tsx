import type { Metadata } from "next";
import Link from "next/link";
import { loadWholesaleOrder } from "@/lib/b2b-orders";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { wholesaleFaDigits } from "@/lib/wholesale-pricing";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  new: "ثبت‌شده",
  accepted: "تأییدشده",
  preparing: "در حال آماده‌سازی",
  ready: "آماده",
  shipped: "در حال ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  rejected: "ردشده"
};

const statusTone: Record<string, string> = {
  new: "bg-tart-gold/15 text-tart-brown",
  accepted: "bg-tart-gold/15 text-tart-brown",
  preparing: "bg-tart-gold/15 text-tart-brown",
  ready: "bg-tart-green/10 text-tart-green",
  shipped: "bg-tart-gold/15 text-tart-brown",
  delivered: "bg-tart-green/10 text-tart-green",
  cancelled: "bg-tart-red/10 text-tart-red-dark",
  rejected: "bg-tart-red/10 text-tart-red-dark"
};

type PageProps = { params: { trackingCode: string } };

function clockLabel(value: string | null | undefined): string {
  const match = String(value ?? "").match(/^(\d{2}:\d{2})/);
  return match ? match[1] : "—";
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return {
    title: `جزئیات سفارش عمدهٔ ${params.trackingCode} | نان تارت کاشمر — TART BREAD`,
    description: "جزئیات سفارش عمده‌فروشی نان تارت؛ اقلام با قیمت پلکانی، حداقل سفارش، بازهٔ ارسال و ظرفیت رزروشده.",
    alternates: { canonical: `/b2b/orders/${params.trackingCode}` },
    robots: { index: false, follow: true }
  };
}

export default async function WholesaleOrderPage({ params }: PageProps) {
  const order = await loadWholesaleOrder(params.trackingCode);

  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-14">
        <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
          <Link href="/" className="hover:text-tart-red-dark">خانه</Link>
          <span className="mx-2">/</span>
          <Link href="/b2b" className="hover:text-tart-red-dark">نان تارت عمده</Link>
          <span className="mx-2">/</span>
          <span>جزئیات سفارش عمده</span>
        </nav>
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-5 text-sm leading-7 text-tart-red-dark">
          سفارش عمده‌ای با کد «{params.trackingCode}» پیدا نشد؛ کد پیگیری را بررسی کنید یا اتصال پایگاه‌داده را ببینید.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/account/b2b" className="inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white">
            سبد عمده‌فروشی
          </Link>
          <Link href="/b2b" className="inline-flex rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold">
            نانوایی‌های کاشمر
          </Link>
        </div>
      </div>
    );
  }

  const statusLabel = statusLabels[order.status] ?? order.status;
  const deliveryLabel = order.delivery_method === "pickup" ? "حضوری از نانوایی" : "پیک داخل کاشمر";
  const hasWindow = Boolean(order.delivery_window_label && order.delivery_window_start && order.delivery_window_end);
  const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
        <Link href="/" className="hover:text-tart-red-dark">خانه</Link>
        <span className="mx-2">/</span>
        <Link href="/b2b" className="hover:text-tart-red-dark">نان تارت عمده</Link>
        <span className="mx-2">/</span>
        <span>جزئیات سفارش عمده</span>
      </nav>

      <div className="rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">سفارش عمده‌فروشی</p>
            <h1 className="mt-2 font-latin text-2xl font-extrabold" dir="ltr">
              {order.tracking_code}
            </h1>
            <p className="mt-2 text-xs text-tart-muted">
              ثبت: <span className="font-nums">{formatJalali(order.created_at, true)}</span>
            </p>
          </div>
          <span className={`rounded-full px-4 py-1.5 text-xs font-bold ${statusTone[order.status] ?? "bg-tart-charcoal/6 text-tart-muted"}`}>
            {statusLabel}
          </span>
        </div>

        <dl className="mt-5 grid gap-4 border-t border-tart-charcoal/8 pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-tart-muted">خریدار عمده</dt>
            <dd className="mt-1 font-bold">{order.business_name}</dd>
            <dd dir="ltr" className="mt-0.5 font-nums text-xs text-tart-muted">{order.contact_phone}</dd>
          </div>
          <div>
            <dt className="text-xs text-tart-muted">روش و بازهٔ تحویل</dt>
            <dd className="mt-1 font-bold">{deliveryLabel}</dd>
            {hasWindow ? (
              <dd className="mt-0.5 text-xs text-tart-charcoal">
                {order.delivery_window_label} ·{" "}
                <span className="font-nums">
                  {wholesaleFaDigits(clockLabel(order.delivery_window_start))} تا{" "}
                  {wholesaleFaDigits(clockLabel(order.delivery_window_end))}
                </span>
              </dd>
            ) : (
              <dd className="mt-0.5 text-xs text-tart-muted">بازهٔ ارسال ثبت نشده است.</dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-tart-muted">تاریخ تحویل</dt>
            <dd className="mt-1 font-nums font-bold">
              {formatJalali(`${order.delivery_date}T12:00:00+03:30`, true)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-tart-muted">محدودهٔ ارسال داخل کاشمر</dt>
            <dd className="mt-1 text-xs text-tart-charcoal">
              {order.delivery_zone_name ?? (order.delivery_method === "pickup" ? "دریافت حضوری از نانوایی" : "—")}
            </dd>
          </div>
        </dl>
      </div>

      <section aria-labelledby="wholesale-order-items" className="mt-6 rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 id="wholesale-order-items" className="text-lg font-extrabold">اقلام سفارش و پلکان قیمت عمده</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">
          قیمت واحد هر قلم بر اساس پلکان تعداد همان محصول هنگام تأیید سفارش روی سرور محاسبه شده است.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
                <th className="p-2.5 text-right font-bold">نانوایی</th>
                <th className="p-2.5 text-right font-bold">محصول</th>
                <th className="p-2.5 text-right font-bold">تعداد</th>
                <th className="p-2.5 text-right font-bold">پلکان تعداد</th>
                <th className="p-2.5 text-right font-bold">قیمت واحد</th>
                <th className="p-2.5 text-right font-bold">جمع قلم</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={`${item.bakery_slug}-${item.product_name}-${index}`} className="border-b border-tart-charcoal/5 last:border-0">
                  <td className="p-2.5 text-xs text-tart-muted">{item.bakery_name}</td>
                  <th scope="row" className="p-2.5 text-right font-bold">{item.product_name}</th>
                  <td className="p-2.5 font-nums">{faNumber(item.quantity)} عدد</td>
                  <td className="p-2.5 text-xs text-tart-muted">
                    {item.tier_min_qty ? `از ${faNumber(item.tier_min_qty)} عدد` : "پلهٔ پایه"}
                  </td>
                  <td className="p-2.5 font-nums">{formatToman(item.wholesale_price)}</td>
                  <td className="p-2.5 font-nums font-bold">{formatToman(item.line_total)}</td>
                </tr>
              ))}
              {order.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-xs text-tart-muted">قلمی برای این سفارش ثبت نشده است.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <dl className="mt-5 grid gap-2 border-t border-tart-charcoal/8 pt-4 text-sm sm:max-w-xs sm:mr-auto">
          <div className="flex justify-between gap-3">
            <dt className="text-tart-muted">مجموع تعداد</dt>
            <dd className="font-nums font-bold">{faNumber(totalQuantity)} عدد</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-tart-muted">جمع مبلغ</dt>
            <dd className="font-nums font-bold">{formatToman(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2 text-base">
            <dt className="font-extrabold">مبلغ کل</dt>
            <dd className="font-nums font-extrabold text-tart-red-dark">{formatToman(order.total)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-tart-muted">ظرفیت رزروشدهٔ این سفارش</dt>
            <dd className="font-nums font-bold">{faNumber(order.capacity_reserved)} عدد</dd>
          </div>
        </dl>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/account/b2b" className="inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
          سبد عمده‌فروشی
        </Link>
        <Link href="/b2b" className="inline-flex rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold transition hover:border-tart-red/40">
          نانوایی‌های کاشمر
        </Link>
      </div>
    </div>
  );
}
