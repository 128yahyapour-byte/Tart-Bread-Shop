"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import type { CardPaymentDetails } from "@/lib/payment-details";
import type { OrderEta } from "@/lib/order-eta";
import { discountTypeLabel } from "@/lib/discount-types";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

interface TrackingOrder {
  id: string;
  order_number: string;
  delivery_method: string;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_time_slot: string | null;
  delivery_date: string | null;
  payment_method: string;
  payment_status: string;
  payment_authority?: string | null;
  status: string;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  discount_code: string | null;
  discount_type?: string | null;
  referral_discount_amount: number;
  referral_code: string | null;
  total: number;
  cancellation_reason: string | null;
  created_at: string;
  estimated_ready_at: string | null;
  receipt_status: string | null;
  receipt_review_note: string | null;
  items: { product_name: string; quantity: number; unit_price: number; line_total: number }[];
  history: { to_status: string; note: string | null; created_at: string }[];
  eta?: OrderEta | null;
  is_gift?: boolean;
  gift_recipient_name?: string | null;
  gift_recipient_phone?: string | null;
  gift_message?: string | null;
}

const statusLabels: Record<string, string> = {
  new: "ثبت‌شده", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

const methodLabels: Record<string, string> = {
  pickup: "تحویل حضوری از مجتمع",
  courier: "ارسال با پیک در کاشمر"
};

/** یادداشت تاریخچه هنگام تغییر روز یا بازهٔ تحویل توسط مشتری */
const RESCHEDULE_NOTE = "تغییر زمان تحویل توسط مشتری";
/** یادداشت تاریخچه هنگام لغو سفارش توسط مشتری */
const CANCEL_NOTE = "لغو سفارش توسط مشتری";
/** فاصلهٔ تازه‌سازی خودکار وضعیت و زمان تقریبی آماده‌شدن (بدون رفرش صفحه) */
const LIVE_POLL_MS = 20_000;

interface LiveOrderUpdate {
  status: string;
  payment_status: string;
  receipt_status: string | null;
  receipt_review_note: string | null;
  delivery_date: string | null;
  delivery_time_slot: string | null;
  estimated_ready_at: string | null;
  eta?: OrderEta | null;
  history: { to_status: string; note: string | null; created_at: string }[];
}

/** امضای کوتاه وضعیت سفارش برای تشخیص تغییر واقعی و جلوگیری از رندر بی‌مورد */
function liveSignature(source: {
  status: string;
  payment_status: string;
  receipt_status: string | null;
  receipt_review_note: string | null;
  delivery_date: string | null;
  delivery_time_slot: string | null;
  eta?: OrderEta | null;
  history: { to_status: string }[];
}): string {
  return JSON.stringify([
    source.status,
    source.payment_status,
    source.receipt_status,
    source.receipt_review_note,
    source.delivery_date,
    source.delivery_time_slot,
    source.eta?.value ?? "",
    source.history?.length ?? 0
  ]);
}

export default function OrderTrackingClient({
  orderNumber,
  initialOrder,
  justCreated = false,
  paymentResult,
  whatsappUrl,
  cardPaymentDetails,
  today,
  viewerIsGiftRecipient = false,
  canCancelOrder = false,
  giftCode = ""
}: {
  orderNumber: string;
  initialOrder: TrackingOrder | null;
  justCreated?: boolean;
  paymentResult?: "success" | "failed";
  whatsappUrl: string | null;
  cardPaymentDetails: CardPaymentDetails;
  today: string;
  viewerIsGiftRecipient?: boolean;
  canCancelOrder?: boolean;
  /** کد پیگیری هدیه برای گیرنده‌ای که با نشست خریدار وارد نشده */
  giftCode?: string;
}) {
  const [order, setOrder] = useState(initialOrder);
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelConfirming, setCancelConfirming] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelMessage, setCancelMessage] = useState("");

  useEffect(() => {
    if (initialOrder) setOrder(initialOrder);
  }, [initialOrder]);

  const liveStatus = order?.status;
  const liveOrderNumber = order?.order_number;
  const orderRef = useRef(order);
  orderRef.current = order;
  const [lastLiveCheck, setLastLiveCheck] = useState<Date | null>(null);
  const [liveNotice, setLiveNotice] = useState("");
  useEffect(() => {
    if (!liveNotice) return;
    const timer = window.setTimeout(() => setLiveNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [liveNotice]);

  /* تازه‌سازی بی‌صدای وضعیت، تحویل و زمان تقریبی آماده‌شدن؛ بدون رفرش صفحه */
  useEffect(() => {
    if (!liveOrderNumber || !liveStatus) return;
    if (!["new", "confirmed", "baking", "ready", "out_for_delivery"].includes(liveStatus)) return;
    let active = true;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const query = giftCode ? `?gift=${encodeURIComponent(giftCode)}` : "";
        const response = await fetch(`/api/orders/${encodeURIComponent(liveOrderNumber)}/live${query}`, { cache: "no-store" });
        const result = await response.json();
        if (!active || !response.ok || !result?.ok || !result.live) return;
        const live = result.live as LiveOrderUpdate;
        setLastLiveCheck(new Date());
        const current = orderRef.current;
        if (!current || liveSignature(live) === liveSignature(current)) return;
        const statusChanged = live.status !== current.status;
        setOrder((previous) => (previous ? { ...previous, ...live } : previous));
        setLiveNotice(statusChanged ? `وضعیت سفارش تازه شد: ${statusLabels[live.status] ?? live.status}` : "اطلاعات و زمان سفارش تازه شد.");
      } catch {
        /* قطعی موقت شبکه؛ نوبت بعدی دوباره تلاش می‌کند */
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), LIVE_POLL_MS);
    const onVisible = () => { if (!document.hidden) void poll(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [liveOrderNumber, liveStatus, giftCode]);

  const canReschedule = !viewerIsGiftRecipient && (order?.status === "new" || order?.status === "confirmed");
  const [rescheduleDate, setRescheduleDate] = useState(
    initialOrder?.delivery_date && initialOrder.delivery_date >= today ? initialOrder.delivery_date : today
  );
  const [rescheduleSlot, setRescheduleSlot] = useState(initialOrder?.delivery_time_slot ?? "");
  const [rescheduleSlots, setRescheduleSlots] = useState<{ slot: string; remaining: number }[]>([]);
  const [rescheduleSlotStatus, setRescheduleSlotStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [rescheduleMessage, setRescheduleMessage] = useState("");
  const [rescheduleError, setRescheduleError] = useState("");

  useEffect(() => {
    if (!order) return;
    setRescheduleDate(order.delivery_date && order.delivery_date >= today ? order.delivery_date : today);
    setRescheduleSlot(order.delivery_time_slot ?? "");
    // بازنشانی فقط با تغییر فیلدهای مؤثر سفارش، نه با هر تازه‌سازی بی‌صدا که شیء تازه می‌سازد.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.delivery_date, order?.delivery_time_slot, today]);

  useEffect(() => {
    if (!order || !canReschedule || !/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate)) {
      setRescheduleSlots([]);
      setRescheduleSlotStatus("idle");
      return;
    }
    const controller = new AbortController();
    setRescheduleSlotStatus("loading");
    fetch(`/api/delivery-slots?date=${encodeURIComponent(rescheduleDate)}&method=${encodeURIComponent(order.delivery_method)}`, {
      cache: "no-store",
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "بررسی ظرفیت بازه‌ها انجام نشد.");
        setRescheduleSlots(result.slots ?? []);
        setRescheduleSlotStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRescheduleSlots([]);
          setRescheduleSlotStatus("error");
        }
      });
    return () => controller.abort();
    // ظرفیت بازه‌ها فقط با تغییر روش/روز/وضعیت خوانده می‌شود تا هر تازه‌سازی بی‌صدای سفارش درخواست اضافه نسازد.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.delivery_method, rescheduleDate, canReschedule]);

  function rescheduleSlotAvailable(value: string): boolean {
    if (rescheduleSlotStatus !== "ready") return true;
    if (rescheduleSlots.some((entry) => entry.slot === value)) return true;
    return rescheduleDate === order?.delivery_date && value === order?.delivery_time_slot;
  }

  async function changeDelivery() {
    if (!order || rescheduleBusy) return;
    if (!rescheduleDate || !rescheduleSlot) {
      setRescheduleError("روز و بازهٔ تحویل را انتخاب کنید.");
      return;
    }
    if (rescheduleDate < today) {
      setRescheduleError("روز تحویل باید امروز یا بعد از آن باشد.");
      return;
    }
    setRescheduleBusy(true);
    setRescheduleError("");
    setRescheduleMessage("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.order_number)}/delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: rescheduleDate, slot: rescheduleSlot })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setRescheduleError(result.message ?? "تغییر زمان تحویل انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setRescheduleMessage(result.message ?? "زمان تحویل سفارش تغییر کرد.");
      setOrder((current) =>
        current
          ? {
              ...current,
              delivery_date: result.deliveryDate ?? current.delivery_date,
              delivery_time_slot: result.deliveryTimeSlot ?? current.delivery_time_slot,
              history: result.unchanged
                ? current.history
                : [
                    ...current.history,
                    { to_status: current.status, note: RESCHEDULE_NOTE, created_at: new Date().toISOString() }
                  ]
            }
          : current
      );
      router.refresh();
    } catch {
      setRescheduleError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setRescheduleBusy(false);
    }
  }

  async function findOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.message ?? "پیگیری سفارش انجام نشد.");
        return;
      }
      setOrder(result.order as TrackingOrder);
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadReceipt() {
    if (!order || !receiptFile || receiptBusy) return;
    setReceiptBusy(true);
    setActionMessage("");
    setActionError("");
    const form = new FormData();
    form.append("file", receiptFile);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.order_number)}/receipt`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setActionError(result.message ?? "بارگذاری رسید انجام نشد.");
        return;
      }
      setOrder({ ...order, receipt_status: "pending", receipt_review_note: null });
      setReceiptFile(null);
      setActionMessage(result.message);
    } catch {
      setActionError("ارتباط برقرار نشد؛ رسید را دوباره بارگذاری کنید.");
    } finally {
      setReceiptBusy(false);
    }
  }

  async function continueOnlinePayment() {
    if (!order || paymentBusy) return;
    setPaymentBusy(true);
    setActionError("");
    setActionMessage("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.order_number)}/payment`, { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.paymentUrl) {
        setActionError(result.message ?? "درگاه پرداخت در دسترس نیست.");
        return;
      }
      window.location.assign(result.paymentUrl);
    } catch {
      setActionError("ارتباط با درگاه برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setPaymentBusy(false);
    }
  }

  async function cancelOrder() {
    if (!order || cancelBusy) return;
    setCancelBusy(true);
    setCancelError("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.order_number)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setCancelError(result.message ?? "لغو سفارش انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setOrder((current) =>
        current
          ? {
              ...current,
              status: "cancelled",
              cancellation_reason: cancelReason.trim() || current.cancellation_reason,
              payment_status: result.refunded ? "refunded" : current.payment_status,
              history: [
                ...current.history,
                { to_status: "cancelled", note: CANCEL_NOTE, created_at: new Date().toISOString() }
              ]
            }
          : current
      );
      setCancelMessage(result.message ?? "سفارش لغو شد.");
      setCancelConfirming(false);
      router.refresh();
    } catch {
      setCancelError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setCancelBusy(false);
    }
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-md px-5 py-14">
        {justCreated && (
          <div className="mb-5 rounded-2xl border border-tart-green/25 bg-tart-green/8 p-4 text-sm leading-7 text-tart-green">
            سفارش ثبت شد. شمارهٔ پیگیری را نگه دارید؛ برای دیدن جزئیات، موبایلی را که هنگام سفارش نوشتید وارد کنید.
          </div>
        )}
        <div className="rounded-3xl border border-tart-charcoal/8 bg-white p-8">
          <h1 className="text-center text-2xl font-extrabold">پیگیری سفارش</h1>
          <p className="mt-2 text-center text-sm leading-7 text-tart-muted">
            سفارش <strong dir="ltr" className="font-latin">{orderNumber}</strong> با موبایل ثبت‌شده بررسی می‌شود.
          </p>
          <form onSubmit={(event) => void findOrder(event)} className="mt-6 space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold">شمارهٔ موبایل سفارش</span>
              <input
                type="tel"
                name="phone"
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left"
                required
              />
            </label>
            {error && <p role="alert" className="rounded-xl bg-tart-red/8 p-3 text-sm text-tart-red-dark">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-full bg-tart-red py-3 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
              {busy ? "در حال بررسی…" : "نمایش وضعیت سفارش"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const cancelled = order.status === "cancelled" || order.status === "returned";
  const isTestPayment = Boolean(order.payment_authority?.startsWith("TEST-"));
  const uniqueHistory = order.history.reduce<typeof order.history>((events, event) => {
    const last = events[events.length - 1];
    if (!last || last.to_status !== event.to_status || event.note === RESCHEDULE_NOTE || (event.note && event.note !== last.note)) {
      events.push(event);
    }
    return events;
  }, []);
  if (!uniqueHistory.length || uniqueHistory[0].to_status !== "new") {
    uniqueHistory.unshift({ to_status: "new", note: "سفارش ثبت شد", created_at: order.created_at });
  }

  return (
    <div>
      {/* فاکتور هدیه بدون مبلغ — فقط هنگام چاپ نمایش داده می‌شود */}
      {order.is_gift && (
        <section className="hidden print:block" aria-label="فاکتور هدیه">
          <div className="p-6 text-center">
            <strong className="text-2xl font-semibold text-tart-accent">نان تارت</strong>
            <p className="mt-1 font-latin text-xs font-medium text-tart-ink-soft">TART BREAD</p>
          </div>
          <div className="mx-auto max-w-md p-6 text-right">
            <h1 className="text-lg font-extrabold">فاکتور هدیه</h1>
            <p className="mt-1 text-xs text-tart-muted">شمارهٔ سفارش: {order.order_number}، {order.delivery_date ? formatJalali(order.delivery_date, true) : "—"}</p>
            {order.gift_message && (
              <div className="mt-4 rounded-2xl border border-tart-red/25 bg-tart-red/5 p-4 text-center">
                <p className="text-sm font-bold">پیام روی کارت هدیه</p>
                <p className="mt-2 text-sm leading-7">«{order.gift_message}»</p>
              </div>
            )}
            <ul className="mt-5 space-y-1.5 border-t border-tart-charcoal/10 pt-4 text-sm">
              {order.items.map((item, index) => (
                <li key={`${item.product_name}-${index}`} className="flex justify-between gap-3">
                  <span>{item.product_name}</span>
                  <span className="font-nums">{item.quantity.toLocaleString("fa-IR")} عدد</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-tart-charcoal/10 pt-4 text-xs leading-7 text-tart-muted">
              <p>روز و بازهٔ تحویل: {order.delivery_time_slot ?? "—"} {order.delivery_date ? `، ${formatJalali(order.delivery_date, true)}` : ""}</p>
              <p>{order.delivery_method === "pickup" ? "دریافت حضوری از مجتمع نان تارت — کاشمر، بلوار سید مرتضی" : "ارسال با پیک در کاشمر"}</p>
              <p className="mt-3 text-center text-sm font-bold text-tart-red">با آرزوی لحظه‌های خوش</p>
            </div>
          </div>
        </section>
      )}
      <div className="mx-auto max-w-3xl px-5 py-10 print:hidden">
      {justCreated && (
        <div className="mb-6 rounded-3xl border border-tart-green/30 bg-tart-green/8 p-6 text-center">
          <h1 className="text-2xl font-semibold text-tart-green">سفارش شما ثبت شد</h1>
          <p className="mt-2 text-sm leading-7">شمارهٔ پیگیری را نگه دارید و وضعیت را در همین صفحه دنبال کنید.</p>
        </div>
      )}
      {paymentResult === "success" && <p role="status" className="mb-5 rounded-2xl bg-tart-green/10 p-4 text-sm font-bold text-tart-green">{isTestPayment ? "پرداخت آزمایشی تأیید شد و به سفارش شما پیوست." : "پرداخت زرین‌پال تأیید شد و به سفارش شما پیوست."}</p>}
      {paymentResult === "failed" && <p role="alert" className="mb-5 rounded-2xl bg-tart-red/8 p-4 text-sm text-tart-red-dark">پرداخت انجام نشد یا از درگاه بازگشتید؛ اگر سفارش آنلاین است، می‌توانید دوباره به درگاه بروید.</p>}
      {liveNotice && (
        <p role="status" className="mb-4 rounded-2xl bg-tart-green/10 p-3.5 text-sm font-bold text-tart-green">{liveNotice}</p>
      )}
      {!cancelled && order.status !== "delivered" && (
        <p className="mb-4 text-[11px] leading-6 text-tart-muted">
          وضعیت و زمان تقریبی آماده‌شدن بدون رفرش صفحه هر {(LIVE_POLL_MS / 1000).toLocaleString("fa-IR")} ثانیه تازه می‌شود
          {lastLiveCheck ? ` · آخرین بررسی ${lastLiveCheck.toLocaleTimeString("fa-IR")}` : ""}.
        </p>
      )}

      <section className="rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-tart-muted">شمارهٔ سفارش</p>
            <strong dir="ltr" className="font-latin font-nums text-xl">{order.order_number}</strong>
          </div>
          <span className={`rounded-full px-4 py-2 text-xs font-bold ${cancelled ? "bg-tart-red/10 text-tart-red-dark" : order.status === "delivered" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
            {statusLabels[order.status] ?? order.status}
          </span>
        </div>

        {order.eta && (
          <div
            aria-live="polite"
            className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 ${
              order.eta.state === "ready" || order.eta.state === "delivered"
                ? "border-tart-green/25 bg-tart-green/8"
                : "border-tart-gold/30 bg-tart-cream"
            }`}
          >
            <span
              aria-hidden
              className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                order.eta.state === "ready" || order.eta.state === "delivered" ? "bg-tart-green/15 text-tart-green" : "bg-tart-gold/20 text-tart-brown"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-xs text-tart-muted">{order.eta.label}</p>
              <p className={`mt-1 text-base font-extrabold ${order.eta.state === "ready" || order.eta.state === "delivered" ? "text-tart-green" : "text-tart-charcoal"}`}>
                {order.eta.value}
              </p>
              {order.eta.hint && <p className="mt-1 text-xs leading-6 text-tart-muted">{order.eta.hint}</p>}
            </div>
          </div>
        )}

        {order.is_gift && (
          <div className="mt-5 rounded-2xl border border-tart-gold/30 bg-tart-gold/8 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <strong className="text-tart-brown">هدیه برای {order.gift_recipient_name ?? "—"}</strong>
              <span className="font-nums text-xs text-tart-brown" dir="ltr">{order.gift_recipient_phone ?? ""}</span>
            </div>
            {order.gift_message && <p className="mt-2 text-xs leading-6 text-tart-brown">پیام کارت هدیه: «{order.gift_message}»</p>}
            {viewerIsGiftRecipient ? (
              <p className="mt-2 text-xs leading-6 text-tart-muted">
                این سفارش برای شما هدیه است؛ وضعیت آن را از همین صفحه دنبال کنید و فاکتور هدیه بدون مبلغ را می‌توانید چاپ کنید.
              </p>
            ) : (
              <p className="mt-2 text-xs leading-6 text-tart-muted">
                کد پیگیری هدیه با پیامک برای گیرنده ارسال شده تا وضعیت و فاکتور بدون مبلغ را از همین صفحه دنبال کند.
              </p>
            )}
            <button type="button" onClick={() => window.print()} className="mt-3 rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white transition hover:bg-tart-charcoal/90">
              چاپ فاکتور هدیه (بدون مبلغ)
            </button>
          </div>
        )}

        <div className="mt-6 border-t border-tart-charcoal/8 pt-5">
          <h2 className="mb-3 text-base font-extrabold">روند سفارش</h2>
          <ol className="space-y-0 border-r-2 border-tart-charcoal/10 pr-4">
            {uniqueHistory.map((event, index) => (
              <li key={`${event.to_status}-${event.created_at}-${index}`} className="relative pb-4 last:pb-0">
                <span className="absolute -right-[22px] top-1 h-3 w-3 rounded-full border-2 border-white bg-tart-red ring-1 ring-tart-red/30" />
                <p className="text-sm font-bold">{statusLabels[event.to_status] ?? event.to_status}</p>
                {event.note && <p className="mt-0.5 text-xs leading-6 text-tart-muted">{event.note}</p>}
                <time className="mt-1 block text-[10px] text-tart-muted">{formatJalali(event.created_at, true)}</time>
              </li>
            ))}
          </ol>
        </div>

        {cancelled && order.cancellation_reason && (
          <p className="mt-4 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">دلیل لغو: {order.cancellation_reason}</p>
        )}

        <div className="mt-6 grid gap-4 border-t border-tart-charcoal/8 pt-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-tart-muted">تحویل</p>
            <p>{order.delivery_method === "pickup" ? "حضوری از مجتمع (بلوار سید مرتضی)" : `پیک — ${order.delivery_address ?? ""}`}</p>
            <p className="text-xs text-tart-muted">{order.delivery_time_slot ?? ""} {order.delivery_date ? `، ${formatJalali(order.delivery_date, true)}` : ""}</p>
          </div>
          {!viewerIsGiftRecipient && (
          <div>
            <p className="text-xs text-tart-muted">پرداخت</p>
            <p>{order.payment_method === "card_to_card" ? "کارت‌به‌کارت" : order.payment_method === "bank_transfer" ? "حواله / واریز بانکی" : order.payment_method === "wholesale_credit" ? "اعتباری عمده" : order.payment_method === "online" ? (isTestPayment ? "زرین‌پال آنلاین (آزمایشی)" : "زرین‌پال آنلاین") : "پرداخت در محل"}</p>
            <p className="text-xs text-tart-muted">{order.payment_status === "paid" ? "پرداخت‌شده" : order.payment_status === "refunded" ? "بازپرداخت‌شده" : order.payment_status === "failed" ? "پرداخت ناموفق" : order.payment_method === "cash_on_delivery" ? "پرداخت هنگام تحویل" : order.payment_method === "wholesale_credit" ? "در انتظار تسویهٔ فاکتور" : "در انتظار پرداخت"}</p>
            {order.payment_method === "online" && order.payment_status !== "paid" && order.payment_status !== "refunded" && (
              <button type="button" onClick={() => void continueOnlinePayment()} disabled={paymentBusy} className="mt-2 rounded-full bg-tart-red px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
                {paymentBusy ? "در حال اتصال…" : "ادامهٔ پرداخت آنلاین"}
              </button>
            )}
            {["card_to_card", "bank_transfer"].includes(order.payment_method) && order.payment_status !== "paid" && (
              <div className="mt-3 rounded-xl bg-tart-cream p-3">
                <p className="text-xs font-bold">{order.payment_method === "bank_transfer" ? "رسید حواله / واریز" : "رسید کارت‌به‌کارت"}</p>
                {cardPaymentDetails.cardNumber ? (
                  <div className="mt-1 text-xs leading-6">
                    {cardPaymentDetails.bankName && <p>بانک: {cardPaymentDetails.bankName}</p>}
                    <p>شماره کارت: <strong dir="ltr" className="font-latin font-nums">{cardPaymentDetails.cardNumber}</strong></p>
                    {cardPaymentDetails.cardHolder && <p>به نام: {cardPaymentDetails.cardHolder}</p>}
                  </div>
                ) : (
                  <p className="mt-1 text-xs leading-6 text-tart-brown">شماره کارت مقصد در تنظیمات پرداخت ثبت نشده است؛ پیش از انتقال وجه با مجتمع تماس بگیرید.</p>
                )}
                {order.receipt_status === "pending" ? (
                  <p className="mt-1 text-xs leading-6 text-tart-muted">رسید دریافت شد و در انتظار بررسی مدیر است.</p>
                ) : (
                  <>
                    {order.receipt_status === "rejected" && <p className="mt-1 text-xs leading-6 text-tart-red-dark">رسید قبلی پذیرفته نشد{order.receipt_review_note ? `: ${order.receipt_review_note}` : "؛ رسید دیگری بارگذاری کنید."}</p>}
                    <label className="mt-2 block text-xs">
                      <span className="mb-1 block">تصویر یا فایل PDF رسید (حداکثر ۵ مگابایت)</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setReceiptFile(event.target.files?.[0] ?? null)} className="block w-full text-xs" />
                    </label>
                    <button type="button" onClick={() => void uploadReceipt()} disabled={!receiptFile || receiptBusy} className="mt-2 rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                      {receiptBusy ? "در حال بارگذاری…" : "بارگذاری رسید"}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          )}
        </div>

        {canReschedule && (
          <div className="mt-6 border-t border-tart-charcoal/8 pt-5">
            <h2 className="text-base font-extrabold">تغییر زمان تحویل</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">
              تا پیش از شروع پخت می‌توانید روز و بازهٔ تحویل را به بازه‌ای با ظرفیت خالی عوض کنید؛ روش تحویل ({methodLabels[order.delivery_method] ?? order.delivery_method}) تغییر نمی‌کند.
            </p>
            <label className="mt-3 block">
              <span className="mb-1.5 block text-xs font-bold">روز تحویل</span>
              <JalaliDatePicker
                value={rescheduleDate}
                onChange={(date) => {
                  setRescheduleDate(date);
                  setRescheduleSlot("");
                  setRescheduleMessage("");
                  setRescheduleError("");
                }}
                min={today}
                showClosures
                className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red"
                ariaLabel="انتخاب روز تحویل جدید"
              />
            </label>
            <fieldset className="mt-3">
              <legend className="mb-2 text-xs font-bold">بازهٔ تحویل</legend>
              <div className="flex flex-wrap gap-2">
                {DELIVERY_SLOTS.map((value) => {
                  const enabled = rescheduleSlotAvailable(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={rescheduleSlot === value}
                      title={value}
                      disabled={!enabled}
                      onClick={() => {
                        setRescheduleSlot(value);
                        setRescheduleMessage("");
                        setRescheduleError("");
                      }}
                      className={`rounded-full border px-5 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${rescheduleSlot === value ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                    >
                      {value.split(" (")[0]}
                    </button>
                  );
                })}
              </div>
              <p role="status" className="mt-2 text-[11px] leading-6 text-tart-muted">
                {rescheduleSlotStatus === "loading"
                  ? "در حال بررسی ظرفیت بازه‌ها…"
                  : rescheduleSlotStatus === "error"
                    ? "بررسی ظرفیت بازه‌ها انجام نشد؛ ظرفیت هنگام ثبت روی سرور بررسی می‌شود."
                    : rescheduleSlotStatus === "ready"
                      ? rescheduleSlots.length
                        ? `بازه‌های دارای ظرفیت خالی: ${rescheduleSlots.map((entry) => entry.slot.split(" (")[0]).join("، ")}`
                        : "برای این روز بازهٔ با ظرفیت خالی نیست یا روز بسته شده است؛ روز دیگری را انتخاب کنید."
                      : ""}
              </p>
            </fieldset>
            {rescheduleError && <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">{rescheduleError}</p>}
            {rescheduleMessage && <p role="status" className="mt-3 rounded-xl bg-tart-green/10 p-3 text-xs leading-6 text-tart-green">{rescheduleMessage}</p>}
            <button
              type="button"
              onClick={() => void changeDelivery()}
              disabled={rescheduleBusy || !rescheduleDate || !rescheduleSlot || !rescheduleSlotAvailable(rescheduleSlot)}
              className="mt-3 rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-charcoal/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {rescheduleBusy ? "در حال ثبت…" : "ثبت زمان تحویل"}
            </button>
          </div>
        )}

        {canCancelOrder && !viewerIsGiftRecipient && !cancelled && (
          order.status === "new" || order.status === "confirmed" ? (
            <div className="mt-6 border-t border-tart-charcoal/8 pt-5">
              <h2 className="text-base font-extrabold">لغو سفارش</h2>
              <p className="mt-1 text-xs leading-6 text-tart-muted">
                تا پیش از شروع پخت می‌توانید سفارش را لغو کنید؛ اگر پرداخت آنلاین موفق داشته باشید، مبلغ به کیف پول حساب‌تان بازمی‌گردد.
              </p>
              {cancelMessage ? (
                <p role="status" className="mt-3 rounded-xl bg-tart-green/10 p-3 text-xs leading-6 text-tart-green">{cancelMessage}</p>
              ) : cancelConfirming ? (
                <div className="mt-3 rounded-xl border border-tart-red/30 bg-tart-red/5 p-3">
                  <p className="text-xs leading-6 text-tart-red-dark">آیا مطمئنید که سفارش را لغو می‌کنید؟ این کار بازگشت‌ناپذیر است.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void cancelOrder()}
                      disabled={cancelBusy}
                      className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {cancelBusy ? "در حال ثبت…" : "بله، سفارش را لغو کن"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setCancelConfirming(false); setCancelError(""); }}
                      className="rounded-full border border-tart-charcoal/15 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <label className="mt-3 block">
                    <span className="mb-1.5 block text-xs font-bold">دلیل لغو (اختیاری)</span>
                    <textarea
                      value={cancelReason}
                      onChange={(event) => setCancelReason(event.target.value.slice(0, 300))}
                      rows={2}
                      maxLength={300}
                      placeholder="مثلاً برنامه‌ام عوض شد"
                      className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  {cancelError && <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">{cancelError}</p>}
                  <button
                    type="button"
                    onClick={() => { setCancelConfirming(true); setCancelError(""); }}
                    className="mt-3 rounded-full border border-tart-red bg-white px-5 py-2.5 text-xs font-bold text-tart-red transition hover:bg-tart-red/8"
                  >
                    لغو سفارش
                  </button>
                </>
              )}
            </div>
          ) : order.status === "baking" || order.status === "ready" || order.status === "out_for_delivery" ? (
            <p className="mt-4 rounded-xl bg-tart-cream p-3 text-xs leading-6 text-tart-muted">
              برای لغو این سفارش با مجتمع تماس بگیرید: <a href="tel:+985155253510" className="font-bold text-tart-red-dark">۰۵۱-۵۵۲۵۳۵۱۰</a>
            </p>
          ) : null
        )}

        <div className="mt-6 border-t border-tart-charcoal/8 pt-4">
          <h2 className="mb-2 text-base font-extrabold">اقلام سفارش</h2>
          <ul className="space-y-1.5 text-sm">
            {order.items.map((item, index) => (
              <li key={`${item.product_name}-${index}`} className="flex justify-between gap-3">
                <span>{item.product_name} × {item.quantity.toLocaleString("fa-IR")}</span>
                {!viewerIsGiftRecipient && <span className="font-nums">{formatToman(item.line_total, false)}</span>}
              </li>
            ))}
          </ul>
          {!viewerIsGiftRecipient && (
          <div className="mt-3 space-y-1 border-t border-tart-charcoal/8 pt-3 text-sm">
            <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><span className="font-nums">{formatToman(order.subtotal, false)}</span></div>
            {order.discount_amount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف {order.discount_code ?? ""}{order.discount_type ? ` — ${discountTypeLabel(order.discount_type)}` : ""}</span><span className="font-nums">− {formatToman(order.discount_amount, false)}</span></div>}
            {order.referral_discount_amount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف معرفی دوستان {order.referral_code ? `(${order.referral_code})` : ""}</span><span className="font-nums">− {formatToman(order.referral_discount_amount, false)}</span></div>}
            {order.shipping_cost > 0 && <div className="flex justify-between"><span className="text-tart-muted">ارسال</span><span className="font-nums">{formatToman(order.shipping_cost, false)}</span></div>}
            <div className="flex justify-between font-extrabold"><span>مبلغ نهایی</span><span className="font-nums text-tart-red">{formatToman(order.total)}</span></div>
          </div>
          )}
        </div>
      </section>
      {(actionMessage || actionError) && <p role={actionError ? "alert" : "status"} className={`mt-4 rounded-xl p-3 text-xs leading-6 ${actionError ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-green/10 text-tart-green"}`}>{actionError || actionMessage}</p>}
      <p className="mt-5 text-center text-xs text-tart-muted">
        پرسشی دربارهٔ سفارش دارید؟ <a href="tel:+985155253510" className="font-bold text-tart-red-dark">۰۵۱-۵۵۲۵۳۵۱۰</a>
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer" className="mr-3 inline-flex rounded-full bg-tart-green px-4 py-2 font-bold text-white">پیام در واتساپ</a>}
      </p>
      </div>
    </div>
  );
}
