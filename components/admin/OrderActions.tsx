"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showAdminToast, showUndoToast } from "@/components/admin/AdminToast";
import { confirmAction } from "@/components/admin/AdminConfirm";

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

export default function OrderActions({
  orderId,
  status,
  paymentStatus,
  paymentMethod,
  canRefund,
  receiptStatus,
  receiptReviewNote,
  receiptUrl,
  adminNotes,
  orderNumber,
  total,
  hasCustomerAccount,
  deliveryMethod,
  couriers,
  assignedCourierId,
  assignedCourierName
}: {
  orderId: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  canRefund: boolean;
  receiptStatus: string | null;
  receiptReviewNote: string | null;
  receiptUrl: string | null;
  adminNotes: string | null;
  orderNumber: string;
  total: number;
  hasCustomerAccount: boolean;
  deliveryMethod: string;
  couriers: { id: string; fullName: string }[];
  assignedCourierId: string | null;
  assignedCourierName: string | null;
}) {
  const router = useRouter();
  const [newStatus, setNewStatus] = useState(status);
  const [note, setNote] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [notes, setNotes] = useState(adminNotes ?? "");
  const [smsMessage, setSmsMessage] = useState("");
  const [receiptNote, setReceiptNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [refundPaid, setRefundPaid] = useState(true);
  const [courierId, setCourierId] = useState(assignedCourierId ?? "");
  const [statusState, setStatusState] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

  async function post(url: string, body: unknown) {
    setBusy(true);
    setStatusState(null);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    setBusy(false);
    setStatusState({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
    return result;
  }

  /* لغو سفارش با دلیل و در صورت پرداخت، بازگشت مبلغ به کیف پول مشتری */
  async function cancelOrder() {
    if (!cancelReason.trim()) {
      setStatusState({ type: "err", text: "برای لغو سفارش، دلیل لغو را بنویسید." });
      return;
    }
    const refundLine = paymentStatus === "paid" && refundPaid
      ? hasCustomerAccount
        ? `\nمبلغ ${total.toLocaleString("fa-IR")} تومان به کیف پول مشتری برمی‌گردد.`
        : `\nپرداخت به‌عنوان برگشت‌خورده علامت می‌خورد؛ بازگشت مبلغ را دستی انجام دهید.`
      : "";
    const confirmed = await confirmAction({
      title: "لغو سفارش",
      description: `سفارش «${orderNumber}» لغو شود؟ این کار در تاریخچه و گزارش رویداد ثبت می‌شود و به مشتری پیامک می‌رود.${refundLine}`,
      confirmLabel: "بله، سفارش لغو شود"
    });
    if (!confirmed) return;
    setBusy(true);
    setStatusState(null);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason, refund: paymentStatus === "paid" && refundPaid })
      });
      const result = await response.json();
      setStatusState({ type: result.ok ? "ok" : "err", text: result.message });
      if (result.ok) {
        setCancelReason("");
        router.refresh();
      }
    } catch {
      setStatusState({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  /* سپردن سفارش به پیک موتوری یا برداشتن آن */
  async function assignCourier() {
    setBusy(true);
    setStatusState(null);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/courier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courierId: courierId || null })
      });
      const result = await response.json();
      setStatusState({ type: result.ok ? "ok" : "err", text: result.message });
      if (result.ok) router.refresh();
    } catch {
      setStatusState({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  /* رد رسید کارت‌به‌کارت با اعلان «برگردان»؛ برگرداندن از همان مسیر سرور است */
  async function rejectReceipt() {
    setBusy(true);
    setStatusState(null);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: receiptNote })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setStatusState({ type: "err", text: result.message ?? "رد رسید انجام نشد." });
        return;
      }
      router.refresh();
      showUndoToast(result.message ?? "رسید رد شد.", async () => {
        try {
          const undoResponse = await fetch(`/api/admin/orders/${orderId}/receipt`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ undo: true })
          });
          const undoResult = await undoResponse.json();
          if (!undoResponse.ok || !undoResult.ok) {
            showAdminToast("err", undoResult.message ?? "برگرداندن رد رسید انجام نشد؛ دوباره تلاش کنید.");
            return;
          }
          setReceiptNote("");
          router.refresh();
          showAdminToast("ok", undoResult.message ?? "رد رسید برگردانده شد.");
        } catch {
          showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
        }
      });
    } catch {
      setStatusState({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" data-print-hide>
      {statusState && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${statusState.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {statusState.text}
        </p>
      )}

      {deliveryMethod === "courier" && !["cancelled", "returned", "delivered"].includes(status) && (
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-2 text-base font-extrabold">پیک موتوری</h2>
          <p className="mb-3 text-xs leading-6 text-tart-muted">
            پس از سپردن سفارش، پیک آن را در پنل مستقل خود می‌بیند و «شروع ارسال» و «تحویل شد» را ثبت می‌کند.
            {assignedCourierName ? ` اکنون با پیک «${assignedCourierName}» است.` : " هنوز پیکی انتخاب نشده است."}
          </p>
          {couriers.length === 0 ? (
            <p className="rounded-xl bg-tart-cream p-3 text-xs text-tart-muted">
              هنوز پیک فعالی ثبت نشده است؛ از بخش «پیک‌های موتوری» در منو پیک تازه بسازید.
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <label className="block flex-1">
                <span className={labelClass}>پیک</span>
                <select value={courierId} onChange={(event) => setCourierId(event.target.value)} className={inputClass}>
                  <option value="">بدون پیک</option>
                  {couriers.map((courier) => (
                    <option key={courier.id} value={courier.id}>{courier.fullName}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => void assignCourier()}
                disabled={busy || (courierId || null) === (assignedCourierId ?? null)}
                className="rounded-full bg-tart-charcoal px-6 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                ثبت ارجاع پیک
              </button>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">تغییر وضعیت</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>وضعیت جدید</span>
            <select value={newStatus} onChange={(event) => setNewStatus(event.target.value)} className={inputClass}>
              {Object.entries(statusLabels)
                .filter(([value]) => value !== "cancelled")
                .map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>یادداشت (اختیاری)</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} className={inputClass} />
          </label>
        </div>
        <button
          type="button"
          onClick={() => void post(`/api/admin/orders/${orderId}/status`, { status: newStatus, note })}
          disabled={busy || newStatus === status}
          className="mt-3 rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
        >
          اعمال وضعیت
        </button>
      </div>

      {!["cancelled", "returned"].includes(status) && (
        <div className="rounded-2xl border border-tart-red/20 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-2 text-base font-extrabold text-tart-red-dark">لغو سفارش</h2>
          <p className="mb-3 text-xs leading-6 text-tart-muted">
            سفارش لغو می‌شود، از شمارش ظرفیت بازهٔ تحویل کنار می‌رود و به مشتری پیامک اطلاع‌رسانی ارسال می‌شود.
            {status === "delivered" ? " این سفارش تحویل شده است؛ در صورت نیاز به برگشت وجه، گزینهٔ بازگشت مبلغ را نگه دارید." : ""}
          </p>
          <label className="block">
            <span className={labelClass}>دلیل لغو (الزامی)</span>
            <textarea
              rows={2}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              className={inputClass}
              placeholder="مثلاً: درخواست مشتری، پایان موجودی، مشکل نشانی…"
            />
          </label>
          {paymentStatus === "paid" && (
            <label className="mt-3 flex items-start gap-2 rounded-xl bg-tart-cream px-3 py-2.5 text-xs leading-6 text-tart-charcoal">
              <input
                type="checkbox"
                checked={refundPaid}
                onChange={(event) => setRefundPaid(event.target.checked)}
                className="mt-1 h-4 w-4 accent-tart-red"
              />
              <span>
                {hasCustomerAccount
                  ? `مبلغ ${total.toLocaleString("fa-IR")} تومان به کیف پول مشتری برگردد`
                  : `پرداخت به‌عنوان برگشت‌خورده علامت بخورد (سفارش حساب مشتری ندارد؛ بازگشت مبلغ دستی انجام می‌شود)`}
              </span>
            </label>
          )}
          <button
            type="button"
            onClick={() => void cancelOrder()}
            disabled={busy || !cancelReason.trim()}
            className="mt-3 rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
          >
            لغو سفارش
          </button>
        </div>
      )}

      {["card_to_card", "bank_transfer"].includes(paymentMethod) && (
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-3 text-base font-extrabold">{paymentMethod === "bank_transfer" ? "رسید حواله / واریز بانکی" : "رسید کارت‌به‌کارت"}</h2>
          {receiptUrl ? (
            <a href={receiptUrl} target="_blank" rel="noreferrer" className="inline-flex rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold text-tart-red-dark">نمایش رسید خصوصی</a>
          ) : receiptStatus ? (
            <p className="text-xs text-tart-muted">پیوند امن رسید در دسترس نیست؛ اگر فایل تازه بارگذاری شده، صفحه را تازه کنید.</p>
          ) : (
            <p className="text-xs text-tart-muted">مشتری هنوز رسیدی بارگذاری نکرده است.</p>
          )}
          {receiptStatus === "pending" && paymentStatus !== "paid" && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-tart-brown">رسید در انتظار بررسی است. پس از مشاهدهٔ فایل، پرداخت را تأیید کنید یا دلیل رد را بنویسید.</p>
              <button
                type="button"
                onClick={() => void post(`/api/admin/orders/${orderId}/paid`, { paymentRef: "" })}
                disabled={busy}
                className="rounded-full bg-tart-green px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                تأیید رسید و پرداخت
              </button>
              <textarea rows={2} value={receiptNote} onChange={(event) => setReceiptNote(event.target.value)} className={inputClass} placeholder="دلیل رد رسید" />
              <button
                type="button"
                onClick={() => void rejectReceipt()}
                disabled={busy || !receiptNote.trim()}
                className="rounded-full border border-tart-red/20 px-5 py-2.5 text-xs font-bold text-tart-red-dark disabled:opacity-50"
              >
                رد رسید
              </button>
            </div>
          )}
          {receiptStatus === "rejected" && <p className="mt-3 rounded-xl bg-tart-red/8 p-3 text-xs text-tart-red-dark">رسید رد شده است{receiptReviewNote ? `: ${receiptReviewNote}` : "؛ منتظر بارگذاری رسید تازه باشید."}</p>}
          {paymentStatus === "paid" && <p className="mt-3 text-xs font-bold text-tart-green">پرداخت تأیید شده است.</p>}
        </div>
      )}

      {["card_to_card", "bank_transfer", "wholesale_credit"].includes(paymentMethod) && paymentStatus !== "paid" && (
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-3 text-base font-extrabold">{paymentMethod === "wholesale_credit" ? "تأیید تسویهٔ اعتباری" : "تأیید دستی پرداخت"}</h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block flex-1">
              <span className={labelClass}>{paymentMethod === "wholesale_credit" ? "شمارهٔ پیگیری یا شرح تسویه" : "شمارهٔ پیگیری (در صورت نبود رسید)"}</span>
              <input dir="ltr" value={paymentRef} onChange={(event) => setPaymentRef(event.target.value)} className={`${inputClass} text-left`} />
            </label>
            <button
              type="button"
              onClick={() => void post(`/api/admin/orders/${orderId}/paid`, { paymentRef })}
              disabled={busy || !paymentRef}
              className="rounded-full bg-tart-green px-6 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {paymentMethod === "wholesale_credit" ? "ثبت تسویه" : "تأیید پرداخت"}
            </button>
          </div>
        </div>
      )}

      {canRefund && paymentStatus === "paid" && (
        <div className="rounded-2xl border border-tart-red/15 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-2 text-base font-extrabold">بازپرداخت آنلاین</h2>
          <p className="mb-3 text-xs leading-6 text-tart-muted">ریورس خودکار زرین‌پال فقط تا ۳۰ دقیقه پس از پرداخت و با IP مجاز سرور انجام می‌شود؛ پرداخت‌های آزمایشی بی‌نیاز از درگاه واقعی بازپرداخت می‌شوند.</p>
          <button
            type="button"
            onClick={() => { if (window.confirm("بازپرداخت کامل این پرداخت آنلاین انجام شود؟")) void post(`/api/admin/orders/${orderId}/refund`, {}); }}
            disabled={busy}
            className="rounded-full border border-tart-red/25 px-5 py-2.5 text-xs font-bold text-tart-red-dark disabled:opacity-50"
          >
            ریورس و ثبت بازپرداخت کامل
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">یادداشت داخلی</h2>
        <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} placeholder="یادداشت فقط برای تیم پنل؛ مشتری نمی‌بیند." />
        <button
          type="button"
          onClick={async () => {
            setBusy(true);
            setStatusState(null);
            const response = await fetch(`/api/admin/orders/${orderId}/notes`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ admin_notes: notes })
            });
            const result = await response.json();
            setBusy(false);
            setStatusState({ type: result.ok ? "ok" : "err", text: result.message });
            if (result.ok) router.refresh();
          }}
          disabled={busy}
          className="mt-3 rounded-full border border-tart-charcoal/10 px-6 py-2.5 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-50"
        >
          ذخیرهٔ یادداشت
        </button>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">پیامک دستی به مشتری</h2>
        <textarea rows={2} value={smsMessage} onChange={(event) => setSmsMessage(event.target.value)} className={inputClass} placeholder="مثلاً: سفارش شما آمادهٔ تحویل است." />
        <button
          type="button"
          onClick={() => void post(`/api/admin/orders/${orderId}/sms`, { message: smsMessage })}
          disabled={busy || !smsMessage.trim()}
          className="mt-3 rounded-full bg-tart-charcoal px-6 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          ارسال پیامک
        </button>
      </div>

      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-full border border-tart-charcoal/10 bg-white px-6 py-3 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red"
      >
        چاپ فاکتور
      </button>
    </div>
  );
}
