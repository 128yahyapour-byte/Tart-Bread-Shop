"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * داشبورد پنل پیک موتوری: سفارش‌های امروز، پیش‌رو و تحویل‌شده‌های اخیر،
 * استخر سفارش‌های آمادهٔ بدون پیک، ثبت تحویل با نام گیرنده/عکس/دلیل ناموفق،
 * و تحویل نقدهای دست پیک به صندوق.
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
  recipientPrefill: string;
  assignedAt: string | null;
  isNew: boolean;
  hasProof: boolean;
  proofNote: string | null;
  failedReason: string | null;
  failedAt: string | null;
  cashHandoverId: string | null;
  deliveredTo: string | null;
}

export interface CourierPoolOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  addressLine: string;
  zoneName: string | null;
  zoneId: string | null;
  dateLabel: string;
  slot: string;
  paymentLabel: string;
  totalLabel: string;
  notes: string | null;
  overdue: boolean;
}

export interface CourierCashSummary {
  count: number;
  amount: number;
  amountLabel: string;
  orders: { id: string; orderNumber: string; totalLabel: string }[];
}

export interface CourierProfile {
  fullName: string;
  phone: string;
  vehicle: string | null;
  statusLabel: string;
  reason: string | null;
  eligible: boolean;
  workDaysLabel: string;
  shiftLabel: string;
  maxConcurrent: number;
  newCount: number;
  zoneIds: string[] | null;
}

type Tab = "today" | "upcoming" | "done";
type Notice = { type: "ok" | "err"; text: string };

const tabLabels: Record<Tab, string> = {
  today: "امروز",
  upcoming: "پیش‌رو",
  done: "تحویل‌شده"
};

const FAILURE_REASONS = ["مشتری در دسترس نبود", "نشانی اشتباه", "از دریافت منصرف شد", "سایر"];

async function fileToDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("خواندن عکس انجام نشد."));
    reader.readAsDataURL(file);
  });
  if (file.size <= 3 * 1024 * 1024) return raw;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return raw;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return raw;
  }
}

export default function CourierPanel({
  courier,
  profile,
  todayFa,
  todayOrders,
  upcomingOrders,
  doneOrders,
  pool,
  cashSummary,
  loadError
}: {
  courier: { fullName: string; phone: string; vehicle: string | null };
  profile: CourierProfile;
  todayFa: string;
  todayOrders: CourierPanelOrder[];
  upcomingOrders: CourierPanelOrder[];
  doneOrders: CourierPanelOrder[];
  pool: CourierPoolOrder[];
  cashSummary: CourierCashSummary;
  loadError?: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("today");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [seenCleared, setSeenCleared] = useState(false);
  const [forms, setForms] = useState<Record<string, { recipientName: string; note: string; cash: boolean; proof: string; proofPreview: string }>>({});
  const [failForms, setFailForms] = useState<Record<string, { open: boolean; reason: string; note: string }>>({});
  const [handoverCounted, setHandoverCounted] = useState(String(cashSummary.amount));
  const [handoverNote, setHandoverNote] = useState("");

  useEffect(() => {
    if (seenCleared || profile.newCount <= 0) return;
    let cancelled = false;
    fetch("/api/courier/seen", { method: "POST" })
      .then(() => {
        if (!cancelled) setSeenCleared(true);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [seenCleared, profile.newCount]);

  const lists: Record<Tab, CourierPanelOrder[]> = { today: todayOrders, upcoming: upcomingOrders, done: doneOrders };
  const visible = lists[tab];
  const showNewBadge = profile.newCount > 0 && !seenCleared;
  const cashCount = todayOrders.filter((order) => order.cashPending).length;
  const cashTotalLabel = useMemo(
    () => todayOrders.filter((order) => order.cashPending).map((order) => order.totalLabel).join(" + "),
    [todayOrders]
  );

  function getForm(order: CourierPanelOrder) {
    return forms[order.id] ?? {
      recipientName: order.recipientPrefill,
      note: "",
      cash: order.cashPending,
      proof: "",
      proofPreview: ""
    };
  }

  function updateForm(orderId: string, patch: Partial<{ recipientName: string; note: string; cash: boolean; proof: string; proofPreview: string }>, base?: CourierPanelOrder) {
    setForms((current) => {
      const fallback = base
        ? {
            recipientName: base.recipientPrefill,
            note: "",
            cash: base.cashPending,
            proof: "",
            proofPreview: ""
          }
        : { recipientName: "", note: "", cash: false, proof: "", proofPreview: "" };
      return { ...current, [orderId]: { ...(current[orderId] ?? fallback), ...patch } };
    });
  }

  async function act(order: CourierPanelOrder, action: "picked") {
    if (!window.confirm(`ارسال سفارش «${order.orderNumber}» به ${order.customerName} آغاز شود؟`)) return;
    setBusy(order.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/courier/orders/${order.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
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

  async function deliver(order: CourierPanelOrder) {
    const form = getForm(order);
    if (form.recipientName.trim().length < 2) {
      setNotice({ type: "err", text: "نام گیرندهٔ سفارش را وارد کنید." });
      return;
    }
    if (!window.confirm(`تحویل سفارش «${order.orderNumber}» به «${form.recipientName.trim()}» ثبت شود؟`)) return;
    setBusy(order.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/courier/orders/${order.id}/delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delivered",
          recipientName: form.recipientName.trim(),
          note: form.note.trim(),
          proofDataUrl: form.proof || undefined,
          cashCollected: form.cash
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت تحویل انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "تحویل ثبت شد." });
      updateForm(order.id, { proof: "", proofPreview: "", note: "" }, order);
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت تحویل انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function failDelivery(order: CourierPanelOrder) {
    const form = failForms[order.id];
    if (!form || !FAILURE_REASONS.includes(form.reason)) {
      setNotice({ type: "err", text: "دلیل تحویل ناموفق را انتخاب کنید." });
      return;
    }
    if (form.reason === "سایر" && form.note.trim().length < 2) {
      setNotice({ type: "err", text: "برای گزینهٔ «سایر» توضیح کوتاهی بنویسید." });
      return;
    }
    setBusy(order.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/courier/orders/${order.id}/delivery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "failed", reason: form.reason, note: form.note.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت تحویل ناموفق انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "تحویل ناموفق ثبت شد." });
      setFailForms((current) => ({ ...current, [order.id]: { open: false, reason: "", note: "" } }));
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت تحویل ناموفق انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function claim(order: CourierPoolOrder) {
    if (!window.confirm(`سفارش «${order.orderNumber}» را برای ارسال برمی‌داری؟`)) return;
    setBusy(`pool-${order.id}`);
    setNotice(null);
    try {
      const response = await fetch("/api/courier/orders/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "برداشتن سفارش انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "سفارش به فهرست شما اضافه شد." });
      setTab("today");
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "برداشتن سفارش انجام نشد." });
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handoverCash() {
    const counted = Math.max(0, Math.floor(Number(handoverCounted) || 0));
    if (!window.confirm(`تحویل نقد ${cashSummary.count.toLocaleString("fa-IR")} سفارش به مبلغ ${counted.toLocaleString("fa-IR")} تومان به صندوق ثبت شود؟`)) return;
    setBusy("handover");
    setNotice(null);
    try {
      const response = await fetch("/api/courier/cash/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countedAmount: counted, note: handoverNote.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت تحویل نقد انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "تحویل نقد ثبت شد." });
      setHandoverNote("");
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت تحویل نقد انجام نشد." });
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
            <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-tart-red font-latin text-[10px] font-bold text-white">
              TART
              {showNewBadge && (
                <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-tart-gold px-1 text-[10px] font-extrabold text-tart-charcoal">
                  {profile.newCount.toLocaleString("fa-IR")}
                </span>
              )}
            </span>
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

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tart-charcoal/8 bg-white px-4 py-3 text-[11px]">
          <span
            className={`rounded-full px-2.5 py-1 font-bold ${
              !profile.eligible
                ? "bg-tart-red/10 text-tart-red-dark"
                : "bg-tart-green/10 text-tart-green"
            }`}
          >
            {profile.statusLabel}
          </span>
          <span className="text-tart-muted">
            شیفت: {profile.shiftLabel} · روزها: {profile.workDaysLabel} · ظرفیت: {profile.maxConcurrent.toLocaleString("fa-IR")} سفارش همزمان
          </span>
        </div>
        {!profile.eligible && profile.reason && (
          <p className="rounded-2xl bg-tart-gold/15 px-4 py-3 text-xs font-bold leading-6 text-tart-brown">{profile.reason}</p>
        )}
        {showNewBadge && (
          <p role="status" className="rounded-2xl bg-tart-gold/20 px-4 py-3 text-xs font-extrabold text-tart-brown">
            {profile.newCount.toLocaleString("fa-IR")} سفارش تازه به شما سپرده شد.
          </p>
        )}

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

        {cashSummary.count > 0 && (
          <section aria-label="تحویل نقد به صندوق" className="rounded-2xl border border-tart-green/25 bg-tart-green/5 p-4">
            <h2 className="text-sm font-extrabold text-tart-green">نقدهای دست شما در انتظار تحویل به صندوق</h2>
            <p className="mt-1 text-[11px] leading-6 text-tart-charcoal">
              {cashSummary.count.toLocaleString("fa-IR")} سفارش تحویل‌شده · مجموع {cashSummary.amountLabel} تومان
              {cashSummary.orders.length > 0 ? ` (${cashSummary.orders.map((order) => order.orderNumber).join("، ")})` : ""}
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="mb-1 block text-[10px] font-bold text-tart-muted">نقد شمارش‌شده (تومان)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  dir="ltr"
                  inputMode="numeric"
                  value={handoverCounted}
                  onChange={(event) => setHandoverCounted(event.target.value)}
                  className="w-36 rounded-xl border border-tart-charcoal/12 bg-white px-3 py-2 text-left font-nums text-xs"
                />
              </label>
              <label className="block min-w-40 flex-1">
                <span className="mb-1 block text-[10px] font-bold text-tart-muted">یادداشت (اختیاری)</span>
                <input
                  value={handoverNote}
                  onChange={(event) => setHandoverNote(event.target.value)}
                  className="w-full rounded-xl border border-tart-charcoal/12 bg-white px-3 py-2 text-xs"
                  placeholder="مثلاً تحویل در پایان شیفت"
                />
              </label>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handoverCash()}
                className="min-h-11 rounded-full bg-tart-green px-4 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {busy === "handover" ? "در حال ثبت…" : "تحویل به صندوق"}
              </button>
            </div>
          </section>
        )}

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

        {tab === "today" && pool.length > 0 && (
          <section aria-label="سفارش‌های آمادهٔ بدون پیک" className="rounded-2xl border border-tart-charcoal/8 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">سفارش‌های آمادهٔ بدون پیک</h2>
              <span className="rounded-full bg-tart-gold/20 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                {pool.length.toLocaleString("fa-IR")} سفارش
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-6 text-tart-muted">
              سفارش آماده‌ای که هنوز پیک ندارد را بردار؛ پس از برداشتن، سفارش در فهرست تو قرار می‌گیرد.
            </p>
            <div className="mt-3 space-y-2">
              {pool.map((order) => (
                <div key={order.id} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong dir="ltr" className="font-latin text-xs font-extrabold">{order.orderNumber}</strong>
                    <span className="text-[11px] text-tart-muted">{order.dateLabel} · {order.slot}</span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-tart-charcoal">{order.customerName}</p>
                  <p className="mt-1 text-[11px] leading-5 text-tart-muted">{order.addressLine}{order.zoneName ? ` · ${order.zoneName}` : ""}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-tart-muted">{order.paymentLabel} · {order.totalLabel} تومان</span>
                    <button
                      type="button"
                      disabled={busy !== null || !profile.eligible}
                      onClick={() => void claim(order)}
                      className="min-h-11 rounded-full bg-tart-charcoal px-4 text-xs font-extrabold text-white transition hover:bg-tart-red disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy === `pool-${order.id}` ? "در حال برداشتن…" : "برداشتن سفارش"}
                    </button>
                  </div>
                  {!profile.eligible && (
                    <p className="mt-1 text-[10px] text-tart-red-dark">{profile.reason ?? profile.statusLabel}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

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
            const form = getForm(order);
            const failForm = failForms[order.id] ?? { open: false, reason: "", note: "" };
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
                    {order.isNew && !seenCleared && (
                      <span className="rounded-full bg-tart-gold/25 px-2.5 py-1 text-[10px] font-extrabold text-tart-brown">تازه</span>
                    )}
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

                  {order.failedReason && !isDone ? (
                    <p className="rounded-xl bg-tart-red/8 px-3 py-2 text-[11px] leading-6 text-tart-red-dark">
                      تحویل ناموفق قبلی: <strong>{order.failedReason}</strong>
                      {order.proofNote ? ` — ${order.proofNote}` : ""}
                    </p>
                  ) : null}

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

                  {isDone && (
                    <div className="rounded-xl bg-tart-green/8 px-3 py-2 text-[11px] leading-6 text-tart-green">
                      تحویل به <strong>{order.deliveredTo ?? order.customerName}</strong>
                      {order.proofNote ? ` — ${order.proofNote}` : ""}
                      {order.cashHandoverId ? " · نقد تحویل صندوق شده" : order.cashPending ? "" : " · نقد تحویل‌شده"}
                      {order.hasProof ? (
                        <>
                          {" · "}
                          <a href={`/api/delivery-proof/${order.id}`} target="_blank" rel="noreferrer" className="font-bold underline underline-offset-2">
                            عکس تحویل
                          </a>
                        </>
                      ) : null}
                    </div>
                  )}
                </div>

                {!isDone ? (
                  <div className="mt-3 space-y-2 border-t border-tart-charcoal/6 pt-3">
                    {!picked ? (
                      <div className="flex gap-2">
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.mapQuery)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-tart-charcoal/12 px-4 py-2.5 text-center text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
                        >
                          مسیریابی
                        </a>
                        <button
                          type="button"
                          onClick={() => void act(order, "picked")}
                          disabled={busy === order.id}
                          className="flex-1 rounded-full bg-tart-charcoal px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === order.id ? "در حال ثبت…" : "شروع ارسال"}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-xl bg-tart-cream/70 p-3">
                        <label className="block">
                          <span className="mb-1 block text-[10px] font-bold text-tart-muted">نام گیرندهٔ سفارش</span>
                          <input
                            value={form.recipientName}
                            onChange={(event) => updateForm(order.id, { recipientName: event.target.value }, order)}
                            className="w-full rounded-xl border border-tart-charcoal/12 bg-white px-3 py-2.5 text-xs"
                            placeholder="نام گیرنده"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[10px] font-bold text-tart-muted">یادداشت تحویل (اختیاری)</span>
                          <input
                            value={form.note}
                            onChange={(event) => updateForm(order.id, { note: event.target.value }, order)}
                            className="w-full rounded-xl border border-tart-charcoal/12 bg-white px-3 py-2.5 text-xs"
                            placeholder="مثلاً تحویل به نگهبانی"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-[10px] font-bold text-tart-muted">عکس تحویل (اختیاری)</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={async (event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              try {
                                const dataUrl = await fileToDataUrl(file);
                                updateForm(order.id, { proof: dataUrl, proofPreview: dataUrl }, order);
                              } catch {
                                setNotice({ type: "err", text: "خواندن عکس انجام نشد؛ عکس دیگری انتخاب کنید." });
                              }
                            }}
                            className="block w-full text-[11px] text-tart-muted file:mr-2 file:rounded-full file:border-0 file:bg-tart-charcoal file:px-3 file:py-1.5 file:text-[11px] file:font-bold file:text-white"
                          />
                          {form.proofPreview && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={form.proofPreview} alt="پیش‌نمایش عکس تحویل" className="mt-2 h-24 w-full rounded-xl object-cover" />
                          )}
                        </label>
                        {order.cashPending ? (
                          <label className="flex items-center justify-between gap-2 rounded-xl bg-tart-green/8 px-3 py-2.5 text-xs font-bold text-tart-green">
                            <span>دریافت نقد {order.totalLabel} تومان هنگام تحویل</span>
                            <input
                              type="checkbox"
                              checked={form.cash}
                              onChange={(event) => updateForm(order.id, { cash: event.target.checked }, order)}
                              className="h-5 w-5 accent-tart-green"
                            />
                          </label>
                        ) : null}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void deliver(order)}
                            disabled={busy === order.id}
                            className="flex-1 rounded-full bg-tart-green px-4 py-2.5 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {busy === order.id ? "در حال ثبت…" : "تحویل شد"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFailForms((current) => ({
                              ...current,
                              [order.id]: { open: !failForm.open, reason: failForm.reason, note: failForm.note }
                            }))}
                            className="rounded-full border border-tart-red/25 px-4 py-2.5 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/5"
                          >
                            تحویل نشد
                          </button>
                        </div>
                        {failForm.open && (
                          <div className="space-y-2 rounded-xl border border-tart-red/20 bg-white p-3">
                            <label className="block">
                              <span className="mb-1 block text-[10px] font-bold text-tart-muted">دلیل تحویل ناموفق</span>
                              <select
                                value={failForm.reason}
                                onChange={(event) => setFailForms((current) => ({
                                  ...current,
                                  [order.id]: { ...failForm, open: true, reason: event.target.value }
                                }))}
                                className="w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2.5 text-xs"
                              >
                                <option value="">انتخاب دلیل…</option>
                                {FAILURE_REASONS.map((reason) => (
                                  <option key={reason} value={reason}>{reason}</option>
                                ))}
                              </select>
                            </label>
                            <input
                              value={failForm.note}
                              onChange={(event) => setFailForms((current) => ({
                                ...current,
                                [order.id]: { ...failForm, open: true, note: event.target.value }
                              }))}
                              className="w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2.5 text-xs"
                              placeholder={failForm.reason === "سایر" ? "توضیح کوتاه (الزامی)" : "توضیح کوتاه (اختیاری)"}
                            />
                            <button
                              type="button"
                              onClick={() => void failDelivery(order)}
                              disabled={busy === order.id}
                              className="w-full rounded-full bg-tart-red px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
                            >
                              ثبت تحویل ناموفق
                            </button>
                            <p className="text-[10px] leading-5 text-tart-muted">
                              سفارش به وضعیت «آمادهٔ تحویل» برمی‌گردد تا مدیر پیگیری کند.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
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
