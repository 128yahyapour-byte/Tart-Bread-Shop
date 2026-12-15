"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

export default function OrderActions({
  orderId,
  status,
  paymentStatus,
  adminNotes
}: {
  orderId: string;
  status: string;
  paymentStatus: string;
  adminNotes: string | null;
}) {
  const router = useRouter();
  const [newStatus, setNewStatus] = useState(status);
  const [note, setNote] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [notes, setNotes] = useState(adminNotes ?? "");
  const [smsMessage, setSmsMessage] = useState("");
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

  return (
    <div className="space-y-4" data-print-hide>
      {statusState && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${statusState.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {statusState.text}
        </p>
      )}

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">تغییر وضعیت</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>وضعیت جدید</span>
            <select value={newStatus} onChange={(event) => setNewStatus(event.target.value)} className={inputClass}>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>یادداشت ({newStatus === "cancelled" ? "دلیل لغو الزامی است" : "اختیاری"})</span>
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

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">پرداخت دستی (کارت‌به‌کارت)</h2>
        {paymentStatus === "paid" ? (
          <p className="rounded-xl bg-tart-green/10 p-3 text-xs font-bold text-tart-green">این سفارش پرداخت‌شده است.</p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <label className="block flex-1">
              <span className={labelClass}>شمارهٔ پیگیری</span>
              <input dir="ltr" value={paymentRef} onChange={(event) => setPaymentRef(event.target.value)} className={`${inputClass} text-left`} />
            </label>
            <button
              type="button"
              onClick={() => void post(`/api/admin/orders/${orderId}/paid`, { paymentRef })}
              disabled={busy || !paymentRef}
              className="rounded-full bg-tart-green px-6 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              تأیید پرداخت
            </button>
          </div>
        )}
      </div>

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
