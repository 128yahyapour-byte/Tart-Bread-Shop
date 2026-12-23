import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { computeOrderEta } from "@/lib/order-eta";
import { discountTypeLabel } from "@/lib/discount-types";
import {
  CUSTOMER_ORDER_STATUS_LABELS,
  buildOrderHistory,
  orderPaymentChip,
  orderReceiptChip,
  orderStatusChip,
  paymentMethodLabel,
  type OrderHistoryEvent
} from "@/lib/account-order-view";
import ReorderOrderButton from "@/components/cart/ReorderOrderButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "جزئیات سفارش", robots: { index: false, follow: false } };

type OrderRow = {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  receipt_status: string | null;
  receipt_review_note: string | null;
  delivery_method: string;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_time_slot: string | null;
  delivery_date: string | null;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  discount_code: string | null;
  discount_type: string | null;
  referral_discount_amount: number;
  referral_code: string | null;
  loyalty_points_redeemed: number;
  loyalty_discount_amount: number;
  wallet_amount_used: number;
  total: number;
  created_at: string;
  is_gift: boolean | null;
  gift_recipient_name: string | null;
  gift_recipient_phone: string | null;
  gift_message: string | null;
  cancellation_reason: string | null;
};

type OrderItemRow = {
  id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  image: { url: string; altText: string | null } | null;
};

const ORDER_SELECT =
  "id, order_number, status, payment_method, payment_status, receipt_status, receipt_review_note, delivery_method, delivery_address, delivery_city, delivery_time_slot, delivery_date, subtotal, shipping_cost, discount_amount, discount_code, discount_type, referral_discount_amount, referral_code, loyalty_points_redeemed, loyalty_discount_amount, wallet_amount_used, total, created_at, is_gift, gift_recipient_name, gift_recipient_phone, gift_message, cancellation_reason";

function ErrorPanel({ message }: { message: string }) {
  return (
    <div className="space-y-3">
      <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
        {message}
      </p>
      <Link
        href="/account/orders"
        className="inline-flex rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
      >
        بازگشت به سفارش‌های من
      </Link>
    </div>
  );
}

export default async function AccountOrderDetailPage({
  params
}: {
  params: { orderNumber: string };
}) {
  const orderNumber = params.orderNumber;
  const session = await getCustomerSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`);
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return <ErrorPanel message={missingConfigMessage()} />;

  const { data: orderRow, error: orderError } = await supabase
    .from("orders")
    .select(ORDER_SELECT)
    .eq("order_number", orderNumber)
    .eq("customer_id", session.customer.id)
    .maybeSingle();
  if (orderError) return <ErrorPanel message="خواندن سفارش انجام نشد؛ دوباره تلاش کنید." />;
  if (!orderRow) notFound();

  const order = orderRow as OrderRow;

  const [itemsResult, historyResult] = await Promise.all([
    supabase
      .from("order_items")
      .select("id, product_id, product_name, quantity, unit_price, line_total")
      .eq("order_id", order.id)
      .order("product_name"),
    supabase
      .from("order_status_history")
      .select("to_status, note, created_at")
      .eq("order_id", order.id)
      .order("created_at")
  ]);

  const items: OrderItemRow[] = itemsResult.error
    ? []
    : ((itemsResult.data ?? []) as Omit<OrderItemRow, "image">[]).map((item) => ({
        ...item,
        product_id: item.product_id ?? null,
        product_name: item.product_name ?? "نان",
        quantity: Number(item.quantity) || 0,
        unit_price: Number(item.unit_price) || 0,
        line_total: Number(item.line_total) || 0,
        image: null
      }));

  /* عکس کوچک هر قلم از عکس جلد (یا نخستین عکس) همان محصول */
  const productIds = [...new Set(items.map((item) => item.product_id).filter((value): value is string => Boolean(value)))];
  if (productIds.length) {
    const { data: images } = await supabase
      .from("product_images")
      .select("product_id, url, alt_text, is_cover, sort_order")
      .in("product_id", productIds)
      .order("sort_order");
    const byProduct = new Map<string, { url: string; altText: string | null }>();
    for (const image of (images ?? []) as {
      product_id: string;
      url: string;
      alt_text: string | null;
      is_cover: boolean;
    }[]) {
      if (!byProduct.has(image.product_id) || image.is_cover) {
        byProduct.set(image.product_id, { url: image.url, altText: image.alt_text ?? null });
      }
    }
    for (const item of items) {
      if (item.product_id) item.image = byProduct.get(item.product_id) ?? null;
    }
  }

  const history: OrderHistoryEvent[] = historyResult.error
    ? []
    : ((historyResult.data ?? []) as OrderHistoryEvent[]).map((event) => ({
        to_status: event.to_status,
        note: event.note ?? null,
        created_at: event.created_at
      }));
  const timeline = buildOrderHistory(history, order.created_at);
  const eta = computeOrderEta(order);

  const statusChip = orderStatusChip(order.status);
  const paymentChip = orderPaymentChip(order);
  const receiptChip = orderReceiptChip(order);
  const cancelled = order.status === "cancelled" || order.status === "returned";
  const canReschedule = order.status === "new" || order.status === "confirmed";
  const isCardOrTransfer = order.payment_method === "card_to_card" || order.payment_method === "bank_transfer";
  const trackingHref = `/orders/${encodeURIComponent(order.order_number)}`;

  const subtotal = Number(order.subtotal) || 0;
  const discountAmount = Number(order.discount_amount) || 0;
  const referralDiscount = Number(order.referral_discount_amount) || 0;
  const loyaltyDiscount = Number(order.loyalty_discount_amount) || 0;
  const loyaltyPoints = Number(order.loyalty_points_redeemed) || 0;
  const walletUsed = Number(order.wallet_amount_used) || 0;
  const shippingCost = Number(order.shipping_cost) || 0;
  const total = Number(order.total) || 0;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-tart-red-dark">جزئیات سفارش</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 dir="ltr" className="font-latin font-nums text-2xl font-extrabold">{order.order_number}</h2>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusChip.className}`}>{statusChip.label}</span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${paymentChip.className}`}>{paymentChip.label}</span>
            </div>
            <p className="mt-1 text-xs text-tart-muted">ثبت سفارش: {formatJalali(order.created_at, true)}</p>
          </div>
          <Link
            href="/account/orders"
            className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
          >
            سفارش‌های من
          </Link>
        </div>

        {order.is_gift && (
          <div className="mt-4 rounded-xl border border-tart-gold/30 bg-tart-gold/8 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-tart-gold/15 px-3 py-1 text-xs font-extrabold text-tart-brown">هدیه</span>
              <strong className="text-tart-brown">گیرنده: {order.gift_recipient_name ?? "—"}</strong>
              <span dir="ltr" className="font-nums text-xs text-tart-brown">{order.gift_recipient_phone ?? "—"}</span>
            </div>
            {order.gift_message && (
              <p className="mt-2 text-xs leading-6 text-tart-brown">پیام کارت هدیه: «{order.gift_message}»</p>
            )}
          </div>
        )}

        {eta && (
          <div
            aria-live="polite"
            className={`mt-4 rounded-2xl border p-4 ${
              eta.state === "ready" || eta.state === "delivered"
                ? "border-tart-green/25 bg-tart-green/8"
                : "border-tart-gold/30 bg-tart-cream"
            }`}
          >
            <p className="text-xs text-tart-muted">{eta.label}</p>
            <p className={`mt-1 text-base font-extrabold ${eta.state === "ready" || eta.state === "delivered" ? "text-tart-green" : "text-tart-charcoal"}`}>
              {eta.value}
            </p>
            {eta.hint && <p className="mt-1 text-xs leading-6 text-tart-muted">{eta.hint}</p>}
          </div>
        )}

        {cancelled && order.cancellation_reason && (
          <p className="mt-4 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">
            دلیل لغو: {order.cancellation_reason}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-tart-charcoal/8 pt-4">
          <ReorderOrderButton orderId={order.id} />
          <Link
            href={trackingHref}
            className="inline-flex min-h-10 items-center rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-charcoal/90"
          >
            {canReschedule ? "تغییر زمان تحویل در صفحهٔ پیگیری" : "صفحهٔ پیگیری سفارش"}
          </Link>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
          <h3 className="text-base font-extrabold">اطلاعات تحویل</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روش تحویل</dt>
              <dd className="font-bold">{order.delivery_method === "pickup" ? "تحویل حضوری از مجتمع" : "ارسال با پیک در کاشمر"}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روز تحویل</dt>
              <dd className="font-nums font-bold">{order.delivery_date ? formatJalali(`${order.delivery_date}T12:00:00+03:30`, true) : "ثبت نشده"}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">بازهٔ تحویل</dt>
              <dd className="font-bold">{order.delivery_time_slot ?? "ثبت نشده"}</dd>
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">نشانی</dt>
              <dd className="mt-1 leading-7">
                {order.delivery_method === "pickup"
                  ? "کاشمر، بلوار سید مرتضی، انتهای میلان — مجتمع نان تارت"
                  : order.delivery_address
                    ? `${order.delivery_address}${order.delivery_city ? ` — ${order.delivery_city}` : ""}`
                    : "نشانی تحویل ثبت نشده است."}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
          <h3 className="text-base font-extrabold">روش پرداخت</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روش پرداخت</dt>
              <dd className="font-bold">{paymentMethodLabel(order.payment_method)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">وضعیت پرداخت</dt>
              <dd>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${paymentChip.className}`}>{paymentChip.label}</span>
              </dd>
            </div>
          </dl>

          {isCardOrTransfer && (
            <div className="mt-4 rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold">
                  {order.payment_method === "bank_transfer" ? "رسید حواله / واریز بانکی" : "رسید کارت‌به‌کارت"}
                </h4>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${receiptChip.className}`}>{receiptChip.label}</span>
              </div>
              <p className="mt-2 text-xs leading-6 text-tart-muted">
                {order.receipt_status === "pending"
                  ? "رسید دریافت شده و در انتظار بررسی مدیر است؛ پس از تأیید، پرداخت ثبت می‌شود."
                  : order.receipt_status === "rejected"
                    ? `رسید بارگذاری‌شده پذیرفته نشد${order.receipt_review_note ? `: ${order.receipt_review_note}` : "؛ برای بارگذاری رسید تازه به صفحهٔ پیگیری سفارش بروید."}`
                    : order.receipt_status === "approved" || order.payment_status === "paid"
                      ? "رسید تأیید شده و پرداخت این سفارش ثبت شده است."
                      : "هنوز رسیدی برای این سفارش بارگذاری نشده است؛ از صفحهٔ پیگیری سفارش رسید را بارگذاری کنید."}
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
        <h3 className="text-base font-extrabold">اقلام سفارش</h3>
        {itemsResult.error ? (
          <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">
            خواندن اقلام سفارش انجام نشد؛ دوباره تلاش کنید.
          </p>
        ) : items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            قلمی برای این سفارش ثبت نشده است.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-tart-charcoal/6">
            {items.map((item, index) => (
              <li key={item.id || `${item.product_name}-${index}`} className="flex flex-wrap items-center gap-3 py-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image.url}
                      alt={item.image.altText ?? item.product_name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-latin text-[7px] font-bold text-tart-brown/60">TART</span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-extrabold">{item.product_name}</strong>
                  <span className="mt-0.5 block font-nums text-[11px] text-tart-muted">
                    {faNumber(item.quantity)} عدد · قیمت واحد {formatToman(item.unit_price, false)}
                  </span>
                </div>
                <strong className="font-nums text-sm">{formatToman(item.line_total, false)}</strong>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 space-y-1 border-t border-tart-charcoal/8 pt-4 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-tart-muted">جمع اقلام</span>
            <span className="font-nums">{formatToman(subtotal, false)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between gap-2 text-tart-green">
              <span>
                تخفیف{order.discount_code ? ` ${order.discount_code}` : ""}
                {order.discount_type ? ` — ${discountTypeLabel(order.discount_type)}` : ""}
              </span>
              <span className="font-nums">− {formatToman(discountAmount, false)}</span>
            </div>
          )}
          {referralDiscount > 0 && (
            <div className="flex justify-between gap-2 text-tart-green">
              <span>تخفیف معرفی دوستان{order.referral_code ? ` (${order.referral_code})` : ""}</span>
              <span className="font-nums">− {formatToman(referralDiscount, false)}</span>
            </div>
          )}
          {loyaltyDiscount > 0 && (
            <div className="flex justify-between gap-2 text-tart-green">
              <span>
                تخفیف امتیاز وفاداری{loyaltyPoints > 0 ? ` (${faNumber(loyaltyPoints)} امتیاز)` : ""}
              </span>
              <span className="font-nums">− {formatToman(loyaltyDiscount, false)}</span>
            </div>
          )}
          {walletUsed > 0 && (
            <div className="flex justify-between gap-2 text-tart-green">
              <span>پرداخت از کیف پول</span>
              <span className="font-nums">− {formatToman(walletUsed, false)}</span>
            </div>
          )}
          {shippingCost > 0 && (
            <div className="flex justify-between gap-2">
              <span className="text-tart-muted">هزینهٔ ارسال</span>
              <span className="font-nums">{formatToman(shippingCost, false)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
            <span>مبلغ نهایی</span>
            <span className="font-nums text-tart-red">{formatToman(total)}</span>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
        <h3 className="text-base font-extrabold">روند سفارش</h3>
        {historyResult.error ? (
          <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">
            خواندن روند سفارش انجام نشد؛ دوباره تلاش کنید.
          </p>
        ) : (
          <ol className="mt-3 space-y-0 border-r-2 border-tart-charcoal/10 pr-4">
            {timeline.map((event, index) => (
              <li key={`${event.to_status}-${event.created_at}-${index}`} className="relative pb-4 last:pb-0">
                <span className="absolute -right-[22px] top-1 h-3 w-3 rounded-full border-2 border-white bg-tart-red ring-1 ring-tart-red/30" />
                <p className="text-sm font-bold">
                  {CUSTOMER_ORDER_STATUS_LABELS[event.to_status] ?? event.to_status}
                </p>
                {event.note && <p className="mt-0.5 text-xs leading-6 text-tart-muted">{event.note}</p>}
                <time className="mt-1 block text-[10px] text-tart-muted">{formatJalali(event.created_at, true)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
