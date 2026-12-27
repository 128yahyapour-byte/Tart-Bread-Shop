"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * داشبورد پنل پیک موتوری: سفارش‌های امروز، پیش‌رو و تحویل‌شده‌های اخیر.
 * هر کارت نشانی و مسیریابی، شمارهٔ تماس مشتری، اقلام، مبلغ قابل دریافت نقد
 * (برای پرداخت در محل) و دکمه‌های «شروع ارسال» و «تحویل شد» را دارد.
 */

export interface CourierPanelOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  addressLine: string;
  zoneName: string | null;
  mapQuery: string;
  dateLabel: string;
  slot: string;
  status: string;
  statusLabel: string;
  items: { name: string; quantity: number }[];
  notes: string | null;
  paymentLabel: string;
  cashPending: boolean;
  totalLabel: string;
  isGift: boolean;
  giftName: string | null;
  giftPhone: string | null;
  overdue: boolean;
}

type Tab = "today" | "upcoming" | "done";
type Notice = { type: "ok" | "err"; text: string };

const tabLabels: Record<Tab, string> = {
  today: "امروز",
  upcoming: "پیش‌رو",
  done: "تحویل‌شده"
};

export default function CourierPanel({
  courier,
  todayFa,
  todayOrders,
  upcomingOrders,
  doneOrders,
  loadError
}: {
  courier: { fullName: string; phone: string; vehicle: string | null };
  todayFa: string;
  todayOrders: CourierPanelOrder[];
  upcomingOrders: CourierPanelOrder[];
  doneOrders: CourierPanelOrder[];
  loadError?: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("today");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cashChecked, setCashChecked] = useState<Record<string, boolean>>({});
  const [loggingOut, setLoggingOut] = useState(false);

  const lists: Record<Tab, CourierPanelOrder[]> = { today: todayOrders, upcoming: upcomingOrders, done: doneOrders };
  const visible = lists[tab];
  const cashTotalLabel = useMemo(() => {
    const items = todayOrders.filter((order) => order.cashPending);
    return items.length > 0 ? items.map((order) => order.totalLabel).join(" + ") : "";
  }, [todayOrders]);
  const cashCount = todayOrders.filter((order) => order.cashPending).length;

  async function act(order: CourierPanelOrder, action: "picked" | "delivered") {
    const confirmText =
      action === "picked"
        ? `ارسال سفارش «${order.orderNumber}» به ${order.customerName} آغاز شود؟`
        : `تحویل سفارش «${order.orderNumber}» به ${order.customerName} ثبت شود؟`;
    if (!window.confirm(confirmText)) return;
    setBusy(order.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/courier/orders/${order.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, cashCollected: action === "delivered" && order.cashPending && cashChecked[order.id] !== false })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت وضعیت انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "وضعیت ثبت شد." });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت وضعیت انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/courier/logout", { method: "POST" });
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-tart-cream">
      <header className="sticky top-0 z-30 border-b border-tart-charcoal/8 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-tart-red font-latin text-[10px] font-bold text-white">TART</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-tart-charcoal">{courier.fullName}</p>
              <p className="truncate text-[11px] text-tart-muted">
                پیک موتوری{courier.vehicle ? ` · ${courier.vehicle}` : ""} · {todayFa}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={loggingOut}
            className="shrink-0 rounded-full border border-tart-charcoal/12 px-3.5 py-2 text-[11px] font-bold text-tart-brown transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-50"
          >
            {loggingOut ? "خروج…" : "خروج"}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4">
        {loadError ? (
          <p className="rounded-2xl bg-tart-red/10 px-4 py-3 text-xs font-bold text-tart-red-dark">{loadError}</p>
        ) : null}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-tart-charcoal/8 bg-white p-3">
            <p className="text-[10px] font-bold text-tart-muted">سفارش امروز</p>
            <p className="mt-1 text-xl font-extrabold text-tart-charcoal">{todayOrders.length.toLocaleString("fa-IR")}</p>
          </div>
          <div className="rounded-2xl border border-tart-charcoal/8 bg-white p-3">
            <p className="text-[10px] font-bold text-tart-muted">در مسیر ارسال</p>
            <p className="mt-1 text-xl font-extrabold text-tart-red-dark">
              {todayOrders.filter((order) => order.status === "out_for_delivery").length.toLocaleString("fa-IR")}
            </p>
          </div>
          <div className="rounded-2xl border border-tart-charcoal/8 bg-white p-3">
            <p className="text-[10px] font-bold text-tart-muted">نقد دریافتنی</p>
            <p className="mt-1 text-sm font-extrabold text-tart-green">{cashCount > 0 ? "دارد" : "ندارد"}</p>
          </div>
        </div>

        {cashCount > 0 ? (
          <p className="rounded-2xl bg-tart-gold/15 px-4 py-3 text-xs font-bold leading-6 text-tart-brown">
            {cashCount.toLocaleString("fa-IR")} سفارش امروز پرداخت در محل دارد؛ هنگام تحویل مبلغ را دریافت کنید: {cashTotalLabel} تومان.
          </p>
        ) : null}

        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-tart-charcoal/8 bg-white p-1">
          {(Object.keys(tabLabels) as Tab[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-2 py-2.5 text-xs font-extrabold transition ${
                tab === key ? "bg-tart-red text-white shadow-sm" : "text-tart-muted hover:bg-tart-cream"
              }`}
            >
              {tabLabels[key]} ({(lists[key].length).toLocaleString("fa-IR")})
            </button>
          ))}
        </div>

        {notice ? (
          <p
            role="status"
            className={`rounded-2xl px-4 py-3 text-xs font-bold ${
              notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
            }`}
          >
            {notice.text}
          </p>
        ) : null}

        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/60 px-4 py-10 text-center text-sm text-tart-muted">
            {tab === "today"
              ? "برای امروز سفارشی به شما سپرده نشده است."
              : tab === "upcoming"
                ? "سفارش پیش‌رویی برای شما ثبت نشده است."
                : "هنوز سفارش تحویل‌شده‌ای ثبت نکرده‌اید."}
          </div>
        ) : null}

        <div className="space-y-3">
          {visible.map((order) => {
            const isDone = order.status === "delivered";
            const picked = order.status === "out_for_delivery";
            return (
              <article
                key={order.id}
                className={`rounded-2xl border bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] ${
                  order.overdue && !isDone ? "border-tart-red/40" : "border-tart-charcoal/8"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong dir="ltr" className="font-latin text-base font-extrabold text-tart-charcoal">
                    {order.orderNumber}
                  </strong>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {order.overdue && !isDone ? (
                      <span className="rounded-full bg-tart-red/10 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark">عقب‌افتاده</span>
                    ) : null}
                    {order.isGift ? (
                      <span className="rounded-full bg-tart-gold/20 px-2.5 py-1 text-[10px] font-bold text-tart-brown">هدیه</span>
                    ) : null}
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        isDone
                          ? "bg-tart-green/10 text-tart-green"
                          : picked
                            ? "bg-tart-red/10 text-tart-red-dark"
                            : "bg-tart-gold/15 text-tart-brown"
                      }`}
                    >
                      {order.statusLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <strong className="text-tart-charcoal">{order.customerName}</strong>
                    <a dir="ltr" href={`tel:${order.customerPhone}`} className="font-nums text-xs font-bold text-tart-red-dark">
                      {order.customerPhone}
                    </a>
                  </div>
                  {order.isGift && order.giftName ? (
                    <p className="rounded-xl bg-tart-gold/12 px-3 py-2 text-xs leading-6 text-tart-brown">
                      گیرندهٔ هدیه: <strong>{order.giftName}</strong>
                      {order.giftPhone ? (
                        <>
                          {" · "}
                          <a dir="ltr" href={`tel:${order.giftPhone}`} className="font-nums font-bold">
                            {order.giftPhone}
                          </a>
                        </>
                      ) : null}
                    </p>
                  ) : null}

                  <p className="rounded-xl bg-tart-cream px-3 py-2 text-xs leading-6 text-tart-charcoal">
                    {order.addressLine}
                    {order.zoneName ? <span className="block text-[10px] text-tart-muted">محدوده: {order.zoneName}</span> : null}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-tart-muted">
                    <span className="rounded-full bg-tart-charcoal/5 px-2.5 py-1 font-bold">{order.dateLabel}</span>
                    <span className="rounded-full bg-tart-charcoal/5 px-2.5 py-1 font-bold">{order.slot}</span>
                    <span className="rounded-full bg-tart-charcoal/5 px-2.5 py-1 font-bold">{order.paymentLabel}</span>
                  </div>

                  <ul className="space-y-1 border-t border-tart-charcoal/6 pt-2 text-xs text-tart-charcoal">
                    {order.items.map((item, index) => (
                      <li key={index} className="flex items-center justify-between gap-2">
                        <span>{item.name}</span>
                        <span className="font-nums font-bold text-tart-muted">×{item.quantity.toLocaleString("fa-IR")}</span>
                      </li>
                    ))}
                  </ul>

                  {order.notes ? (
                    <p className="rounded-xl bg-tart-gold/12 px-3 py-2 text-xs leading-6 text-tart-brown">یادداشت: {order.notes}</p>
                  ) : null}
                </div>

                {!isDone ? (
                  <div className="mt-3 space-y-2 border-t border-tart-charcoal/6 pt-3">
                    {order.cashPending ? (
                      <label className="flex items-center justify-between gap-2 rounded-xl bg-tart-green/8 px-3 py-2.5 text-xs font-bold text-tart-green">
                        <span>
                          دریافت نقد {order.totalLabel} تومان هنگام تحویل
                        </span>
                        <input
                          type="checkbox"
                          checked={cashChecked[order.id] !== false}
                          onChange={(event) => setCashChecked((prev) => ({ ...prev, [order.id]: event.target.checked }))}
                          className="h-5 w-5 accent-tart-green"
                        />
                      </label>
                    ) : null}

                    <div className="flex gap-2">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.mapQuery)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-tart-charcoal/12 px-4 py-2.5 text-center text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
                      >
                        مسیریابی
                      </a>
                      {!picked ? (
                        <button
                          type="button"
                          onClick={() => void act(order, "picked")}
                          disabled={busy === order.id}
                          className="flex-1 rounded-full bg-tart-charcoal px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === order.id ? "در حال ثبت…" : "شروع ارسال"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void act(order, "delivered")}
                          disabled={busy === order.id}
                          className="flex-1 rounded-full bg-tart-green px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === order.id ? "در حال ثبت…" : "تحویل شد"}
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
