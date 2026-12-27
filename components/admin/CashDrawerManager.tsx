"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAdminLiveTick } from "@/components/admin/AdminLive";
import { AdminInlineListSkeleton, AdminKpiCardsSkeleton } from "@/components/admin/AdminSkeleton";
import { formatJalali } from "@/lib/jalali";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { formatToman, faNumber } from "@/lib/money";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import type { CashDrawerClose, CashDrawerData, CashDrawerOrder, CashDrawerSummary } from "@/lib/cash-drawer";

type MarkField = "cash_received" | "courier_handover";

const paymentMethodLabels: Record<string, string> = {
  cash_on_delivery: "پرداخت در محل",
  card_to_card: "کارت‌به‌کارت",
  online: "پرداخت آنلاین"
};

const paymentStatusLabels: Record<string, string> = {
  pending: "در انتظار پرداخت",
  paid: "پرداخت‌شده",
  failed: "ناموفق",
  refunded: "بازگشت‌خورده",
  partially_refunded: "برگشت جزئی"
};

const receiptLabels: Record<string, string> = {
  pending: "رسید در انتظار بررسی",
  approved: "رسید تأییدشده",
  rejected: "رسید ردشده"
};

const deliveryLabels: Record<string, string> = {
  pickup: "تحویل حضوری",
  courier: "ارسال با پیک"
};

const orderStatusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

function formatDateLabel(date: string): string {
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

function signedToman(value: number): string {
  if (value < 0) return `− ${formatToman(Math.abs(value), false)} تومان`;
  return `${formatToman(value, false)} تومان`;
}

export default function CashDrawerManager({
  initialDate,
  canReopen
}: {
  initialDate: string;
  canReopen: boolean;
}) {
  const [date, setDate] = useState(initialDate);
  const [data, setData] = useState<CashDrawerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [countedCash, setCountedCash] = useState("");
  const [closeNote, setCloseNote] = useState("");
  const [savingClose, setSavingClose] = useState(false);
  const [reopenNote, setReopenNote] = useState("");
  const [reopening, setReopening] = useState(false);
  const [busyHandover, setBusyHandover] = useState<string | null>(null);
  const liveTick = useAdminLiveTick();
  const loadedDate = useRef<string | null>(null);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const dateChanged = loadedDate.current !== date;
    if (dateChanged) {
      loadedDate.current = date;
      setLoading(true);
      setLoadError("");
      setData(null);
    }
    fetch(`/api/admin/cash-drawer?date=${encodeURIComponent(date)}`, {
      cache: "no-store",
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) {
          throw new Error(result.message ?? "خواندن صندوق روز انجام نشد.");
        }
        setData({
          date: result.date,
          summary: result.summary as CashDrawerSummary,
          orders: (result.orders ?? []) as CashDrawerOrder[],
          close: (result.close ?? null) as CashDrawerClose | null,
          courierHandovers: (result.courierHandovers ?? []) as CashDrawerData["courierHandovers"]
        });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "خواندن صندوق روز انجام نشد.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, reloadKey, liveTick]);

  const summary: CashDrawerSummary = data?.summary ?? {
    cashOnDelivery: 0,
    cashReceived: 0,
    cardPending: 0,
    cardApproved: 0,
    onlinePaid: 0,
    orderCount: 0
  };
  const orders = data?.orders ?? [];
  const close = data?.close ?? null;
  const courierHandovers = data?.courierHandovers ?? [];
  const pendingHandovers = courierHandovers.filter((handover) => handover.status === "pending");
  const isClosed = Boolean(close && !close.reopened_at);
  const expectedCash = summary.cashReceived;
  const trimmedCounted = countedCash.trim();
  const countedNumber = Number(trimmedCounted);
  const hasValidCounted =
    trimmedCounted !== "" &&
    Number.isFinite(countedNumber) &&
    Number.isInteger(countedNumber) &&
    countedNumber >= 0;
  const difference = hasValidCounted ? countedNumber - expectedCash : null;

  const summaryCards = [
    {
      label: "نقد در محل",
      value: summary.cashOnDelivery,
      hint: `دریافت‌شده: ${formatToman(summary.cashReceived)}`
    },
    { label: "کارت‌به‌کارت در انتظار", value: summary.cardPending },
    { label: "کارت‌به‌کارت تأییدشده", value: summary.cardApproved },
    { label: "پرداخت آنلاین", value: summary.onlinePaid }
  ];

  async function toggleOrder(order: CashDrawerOrder, field: MarkField, value: boolean) {
    if (busyOrderId) return;
    setBusyOrderId(order.id);
    try {
      const response = await fetch(`/api/admin/cash-drawer/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, field, value })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ تغییر صندوق روز انجام نشد.");
      showAdminToast("ok", result.message);
      setReloadKey((key) => key + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "ذخیرهٔ تغییر صندوق روز انجام نشد.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function closeDay() {
    if (savingClose || loading) return;
    if (!hasValidCounted) {
      showAdminToast("err", "مبلغ نقد شمرده‌شده را به‌صورت عدد صحیح و صفر یا بیشتر وارد کنید.");
      return;
    }
    setSavingClose(true);
    try {
      const response = await fetch("/api/admin/cash-drawer/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, countedCash: countedNumber, note: closeNote })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "بستن حساب روز انجام نشد.");
      showAdminToast("ok", result.message);
      setCountedCash("");
      setCloseNote("");
      setReloadKey((key) => key + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "بستن حساب روز انجام نشد.");
    } finally {
      setSavingClose(false);
    }
  }

  async function reopenDay() {
    if (reopening || loading) return;
    if (reopenNote.trim().length < 2) {
      showAdminToast("err", "برای بازگشایی حساب روز، یادداشت بنویسید.");
      return;
    }
    setReopening(true);
    try {
      const response = await fetch("/api/admin/cash-drawer/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, note: reopenNote })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "بازگشایی حساب روز انجام نشد.");
      showAdminToast("ok", result.message);
      setReopenNote("");
      setReloadKey((key) => key + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "بازگشایی حساب روز انجام نشد.");
    } finally {
      setReopening(false);
    }
  }

  async function confirmCourierHandover(handoverId: string) {
    if (busyHandover) return;
    setBusyHandover(handoverId);
    try {
      const response = await fetch(`/api/admin/cash-drawer/courier-handovers/${encodeURIComponent(handoverId)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: "" })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "تأیید تحویل نقد انجام نشد.");
      showAdminToast("ok", result.message);
      setReloadKey((key) => key + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "تأیید تحویل نقد انجام نشد.");
    } finally {
      setBusyHandover(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">مدیریت پول امروز</p>
          <h1 className="mt-1 text-2xl font-extrabold">صندوق امروز</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
            جمع نقد در محل، کارت‌به‌کارت و پرداخت آنلاین روز را ببینید، دریافت نقد و تحویل پیک را علامت بزنید و حساب پایان روز را ببندید.
          </p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">تاریخ تهران</span>
          <JalaliDatePicker
            value={date}
            onChange={(value) => {
              setDate(value);
              setCountedCash("");
              setCloseNote("");
              setReopenNote("");
            }}
            className="rounded-xl border border-tart-charcoal/10 bg-white px-4 py-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red"
            ariaLabel="انتخاب تاریخ صندوق روز"
          />
          <span className="mt-1 block text-[10px] text-tart-muted">{date ? formatDateLabel(date) : "—"}</span>
        </label>
      </header>

      {loadError && (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-6 text-tart-red-dark">
          {loadError}
        </p>
      )}

      {loading && !data && !loadError ? (
        <AdminKpiCardsSkeleton count={4} columns="sm:grid-cols-2 xl:grid-cols-4" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => (
            <div key={card.label} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
              <span className="text-xs font-semibold text-tart-muted">{card.label}</span>
              <b className="mt-1 block font-nums text-2xl font-extrabold text-tart-red">
                {loadError ? "—" : loading || !data ? "…" : formatToman(card.value)}
              </b>
              {card.hint && <span className="mt-1 block text-[10px] text-tart-muted">{loadError ? "—" : loading || !data ? "در حال محاسبه…" : card.hint}</span>}
            </div>
          ))}
        </div>
      )}

      {courierHandovers.length > 0 && (
        <section aria-labelledby="courier-handovers-title" className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="courier-handovers-title" className="font-extrabold">تحویل نقد پیک‌ها به صندوق</h2>
              <p className="mt-1 text-xs text-tart-muted">مبالغ نقدی که پیک‌ها پس از تحویل سفارش‌ها به صندوق آورده‌اند؛ با تأیید، تسویه ثبت می‌شود.</p>
            </div>
            <span className="rounded-full bg-tart-gold/15 px-3 py-1 text-[11px] font-bold text-tart-brown">
              {faNumber(pendingHandovers.length)} در انتظار تأیید
            </span>
          </div>
          <ul className="mt-4 space-y-2">
            {courierHandovers.map((handover) => (
              <li key={handover.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tart-charcoal/8 bg-tart-cream/40 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-tart-charcoal">{handover.courierName}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-tart-muted">
                    {faNumber(handover.orderCount)} سفارش · {formatToman(handover.amount, false)} تومان مورد انتظار · {formatJalali(handover.createdAt, true)}
                  </p>
                  {handover.difference !== 0 && (
                    <p className={`mt-0.5 text-[11px] font-bold ${handover.difference < 0 ? "text-tart-red-dark" : "text-tart-green"}`}>
                      شمارش پیک: {formatToman(handover.countedAmount, false)} تومان · اختلاف {signedToman(handover.difference)}
                    </p>
                  )}
                  {handover.note && <p className="mt-1 text-[11px] text-tart-muted">یادداشت پیک: {handover.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${handover.status === "confirmed" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
                    {handover.status === "confirmed" ? "تأیید و تسویه شد" : "در انتظار تأیید صندوق"}
                  </span>
                  {handover.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => void confirmCourierHandover(handover.id)}
                      disabled={busyHandover === handover.id}
                      className="min-h-10 rounded-full bg-tart-green px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      {busyHandover === handover.id ? "در حال تأیید…" : "تأیید دریافت نقد"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="order-2 space-y-4 lg:order-1 lg:col-span-2" aria-labelledby="cash-drawer-orders-title">
          <div className="overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-tart-charcoal/8 px-4 py-4 sm:px-5">
              <div>
                <h2 id="cash-drawer-orders-title" className="font-extrabold">سفارش‌های این روز</h2>
                <p className="mt-1 text-xs text-tart-muted">سفارش‌های ثبت‌شده در {date ? formatDateLabel(date) : "این روز"}</p>
              </div>
              <span className="text-xs text-tart-muted">{faNumber(orders.length)} سفارش</span>
            </div>

            {loading ? (
              <div className="p-4">
                <AdminInlineListSkeleton rows={5} />
              </div>
            ) : orders.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState
                  title="برای این روز سفارشی ثبت نشده است."
                  description="سفارش‌های ثبت‌شده در این روز با وضعیت پرداخت و دریافت نقدشان این‌جا فهرست می‌شوند."
                  action={{ label: "دیدن سفارش‌ها", href: "/admin/orders" }}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-sm">
                  <thead className="bg-tart-cream text-xs text-tart-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-right font-bold">شمارهٔ سفارش</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">مشتری</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">مبلغ (تومان)</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">پرداخت</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">رسید</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">تحویل</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">اقدام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-tart-charcoal/6">
                    {orders.map((order) => {
                      const cashReceived = Boolean(order.cash_received_at);
                      const courierHandover = Boolean(order.courier_handover_at);
                      return (
                        <tr key={order.id} className="align-top hover:bg-tart-cream/50">
                          <td className="px-4 py-3">
                            <Link
                              href={`/admin/orders/${order.id}`}
                              dir="ltr"
                              className="font-latin text-xs font-bold text-tart-red-dark"
                            >
                              {order.order_number}
                            </Link>
                            <span className="mt-1 block font-nums text-[10px] text-tart-muted">
                              {formatJalali(order.created_at, true)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <strong className="block">{order.customer_name}</strong>
                            <span dir="ltr" className="font-nums text-[10px] text-tart-muted">{order.customer_phone}</span>
                          </td>
                          <td className="px-4 py-3 font-nums text-xs">{formatToman(order.total, false)}</td>
                          <td className="px-4 py-3 text-xs">
                            <div className="flex flex-wrap gap-1.5">
                              <span className="rounded-full bg-tart-charcoal/6 px-2.5 py-0.5 text-[10px] font-bold text-tart-charcoal">
                                {paymentMethodLabels[order.payment_method] ?? order.payment_method}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  order.payment_status === "paid"
                                    ? "bg-tart-green/10 text-tart-green"
                                    : order.payment_status === "failed" || order.payment_status === "refunded"
                                      ? "bg-tart-red/8 text-tart-red-dark"
                                      : "bg-tart-gold/15 text-tart-brown"
                                }`}
                              >
                                {paymentStatusLabels[order.payment_status] ?? order.payment_status}
                              </span>
                              {order.status === "cancelled" && (
                                <span className="rounded-full bg-tart-red/10 px-2.5 py-0.5 text-[10px] font-bold text-tart-red-dark">لغوشده</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {order.payment_method === "card_to_card" ? (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  order.receipt_status === "pending"
                                    ? "bg-tart-gold/15 text-tart-brown"
                                    : order.receipt_status === "approved"
                                      ? "bg-tart-green/10 text-tart-green"
                                      : order.receipt_status === "rejected"
                                        ? "bg-tart-red/8 text-tart-red-dark"
                                        : "bg-tart-charcoal/6 text-tart-muted"
                                }`}
                              >
                                {order.receipt_status
                                  ? receiptLabels[order.receipt_status] ?? order.receipt_status
                                  : "رسیدی بارگذاری نشده"}
                              </span>
                            ) : (
                              <span className="text-[10px] text-tart-muted">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="block font-bold">{deliveryLabels[order.delivery_method] ?? order.delivery_method}</span>
                            <span className="mt-1 block text-[10px] text-tart-muted">
                              {orderStatusLabels[order.status] ?? order.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-2">
                              {order.payment_method === "cash_on_delivery" && (
                                <button
                                  type="button"
                                  aria-pressed={cashReceived}
                                  disabled={isClosed || busyOrderId === order.id}
                                  onClick={() => void toggleOrder(order, "cash_received", !cashReceived)}
                                  className={`rounded-full border px-3 py-1.5 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    cashReceived
                                      ? "border-tart-green/30 bg-tart-green/10 text-tart-green"
                                      : "border-tart-charcoal/12 bg-white text-tart-charcoal hover:border-tart-red/35"
                                  }`}
                                >
                                  {busyOrderId === order.id ? "…" : `نقد دریافت شد${cashReceived ? " ✓" : ""}`}
                                </button>
                              )}
                              {order.delivery_method === "courier" && (
                                <button
                                  type="button"
                                  aria-pressed={courierHandover}
                                  disabled={isClosed || busyOrderId === order.id}
                                  onClick={() => void toggleOrder(order, "courier_handover", !courierHandover)}
                                  className={`rounded-full border px-3 py-1.5 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    courierHandover
                                      ? "border-tart-green/30 bg-tart-green/10 text-tart-green"
                                      : "border-tart-charcoal/12 bg-white text-tart-charcoal hover:border-tart-red/35"
                                  }`}
                                >
                                  {busyOrderId === order.id ? "…" : `تحویل به پیک${courierHandover ? " ✓" : ""}`}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <aside className="order-1 lg:order-2">
          <div className="space-y-2 rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">بستن حساب روز</h2>
              {isClosed && (
                <span className="rounded-full bg-tart-green/10 px-3 py-1 text-[10px] font-bold text-tart-green">بسته شد</span>
              )}
            </div>

            {loading ? (
              <div className="mt-3">
                <AdminInlineListSkeleton rows={3} />
              </div>
            ) : !data ? (
              <p className="mt-3 text-sm text-tart-muted">دادهٔ این روز در دسترس نیست.</p>
            ) : isClosed && close ? (
              <>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-tart-muted">نقد شمرده‌شده</dt>
                    <dd className="font-nums font-bold">{formatToman(close.counted_cash)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-tart-muted">مبلغ مورد انتظار</dt>
                    <dd className="font-nums">{formatToman(close.expected_cash)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-tart-muted">اختلاف</dt>
                    <dd className={`font-nums font-bold ${close.difference < 0 ? "text-tart-red" : "text-tart-green"}`}>
                      {signedToman(close.difference)}
                    </dd>
                  </div>
                </dl>
                {close.note && (
                  <p className="mt-3 rounded-xl bg-tart-cream p-3 text-xs leading-6">یادداشت: {close.note}</p>
                )}
                <p className="mt-2 text-[10px] text-tart-muted">بسته‌شده در {formatJalali(close.closed_at, true)}</p>

                {canReopen ? (
                  <div className="mt-4 space-y-2 border-t border-tart-charcoal/8 pt-4">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">یادداشت بازگشایی</span>
                      <textarea
                        rows={2}
                        value={reopenNote}
                        onChange={(event) => setReopenNote(event.target.value)}
                        className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm"
                        placeholder="دلیل بازگشایی حساب روز"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void reopenDay()}
                      disabled={reopening || loading}
                      className="w-full rounded-full border border-tart-red/25 bg-white px-5 py-2.5 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-50"
                    >
                      {reopening ? "در حال بازگشایی…" : "بازگشایی"}
                    </button>
                  </div>
                ) : (
                  <p className="mt-3 text-[10px] leading-6 text-tart-muted">برای بازگشایی حساب روز فقط مدیر ارشد دسترسی دارد.</p>
                )}
              </>
            ) : (
              <>
                <label className="mt-3 block">
                  <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">نقد شمرده‌شده (تومان)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    dir="ltr"
                    value={countedCash}
                    onChange={(event) => setCountedCash(event.target.value)}
                    className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left font-nums"
                    placeholder="۰"
                  />
                </label>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-tart-muted">مبلغ مورد انتظار</dt>
                    <dd className="font-nums font-bold">{formatToman(expectedCash)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-tart-muted">اختلاف</dt>
                    <dd className={`font-nums font-bold ${difference === null ? "text-tart-muted" : difference < 0 ? "text-tart-red" : "text-tart-green"}`}>
                      {difference === null ? "—" : signedToman(difference)}
                    </dd>
                  </div>
                </dl>
                {difference !== null && (
                  <p className={`mt-1 text-[10px] font-bold ${difference < 0 ? "text-tart-red" : "text-tart-green"}`}>
                    {difference < 0
                      ? "کمبود نقد نسبت به مبلغ مورد انتظار"
                      : difference > 0
                        ? "اضافه نقد نسبت به مبلغ مورد انتظار"
                        : "مبلغ شمرده‌شده با مورد انتظار برابر است"}
                  </p>
                )}
                <label className="mt-4 block">
                  <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">یادداشت (اختیاری)</span>
                  <textarea
                    rows={2}
                    value={closeNote}
                    onChange={(event) => setCloseNote(event.target.value)}
                    className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm"
                    placeholder="توضیح کوتاه دربارهٔ صندوق امروز"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void closeDay()}
                  disabled={savingClose || loading || !hasValidCounted}
                  className="mt-4 w-full rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingClose ? "در حال بستن…" : "بستن حساب روز"}
                </button>
                <p className="mt-2 text-[10px] leading-6 text-tart-muted">
                  مبلغ مورد انتظار از سفارش‌های «نقد دریافت شد» همین روز محاسبه می‌شود. پس از بستن، تغییر سفارش‌های این روز قفل می‌شود.
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
