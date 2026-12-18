"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CardPaymentDetails } from "@/lib/payment-details";

export default function WholesaleInvoiceActions({
  orderNumber,
  paymentMethod,
  paymentStatus,
  receiptStatus,
  receiptReviewNote,
  canPayOnline,
  cardPaymentDetails
}: {
  orderNumber: string;
  paymentMethod: string;
  paymentStatus: string;
  receiptStatus: string | null;
  receiptReviewNote: string | null;
  canPayOnline: boolean;
  cardPaymentDetails: CardPaymentDetails;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function payOnline() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/payment`, { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.paymentUrl) {
        setMessage({ ok: false, text: result.message ?? "پیوند پرداخت دریافت نشد؛ دوباره تلاش کنید." });
        return;
      }
      window.location.assign(result.paymentUrl);
    } catch {
      setMessage({ ok: false, text: "ارتباط با درگاه برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  async function uploadReceipt() {
    if (!file || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/receipt`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setMessage({ ok: false, text: result.message ?? "بارگذاری رسید انجام نشد." });
        return;
      }
      setMessage({ ok: true, text: result.message ?? "رسید ثبت شد و در انتظار بررسی مدیر است." });
      setFile(null);
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  const needsReceipt = paymentStatus !== "paid" && ["card_to_card", "bank_transfer"].includes(paymentMethod);

  return (
    <div className="mt-4 space-y-3 border-t border-tart-charcoal/8 pt-4">
      {paymentStatus !== "paid" && canPayOnline && (
        <button type="button" onClick={() => void payOnline()} disabled={busy} className="w-full rounded-full bg-tart-red px-4 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          {busy ? "در حال اتصال…" : "پرداخت آنلاین با زرین‌پال"}
        </button>
      )}

      {needsReceipt && (
        <div className="rounded-xl bg-tart-cream p-3 text-xs leading-6">
          <p className="font-bold">{paymentMethod === "bank_transfer" ? "اطلاعات حواله / واریز" : "اطلاعات کارت‌به‌کارت"}</p>
          {cardPaymentDetails.cardNumber ? (
            <div className="mt-1">
              {cardPaymentDetails.bankName && <p>بانک: {cardPaymentDetails.bankName}</p>}
              <p>شماره کارت: <strong dir="ltr" className="font-latin font-nums">{cardPaymentDetails.cardNumber}</strong></p>
              {cardPaymentDetails.cardHolder && <p>به نام: {cardPaymentDetails.cardHolder}</p>}
            </div>
          ) : (
            <p className="mt-1 text-tart-brown">اطلاعات مقصد در تنظیمات پرداخت ثبت نشده است؛ پیش از انتقال وجه با مجتمع تماس بگیرید.</p>
          )}
          {receiptStatus === "pending" ? (
            <p className="mt-2 text-tart-muted">رسید دریافت شد و در انتظار بررسی مدیر است.</p>
          ) : (
            <>
              {receiptStatus === "rejected" && <p className="mt-2 text-tart-red-dark">رسید قبلی پذیرفته نشد{receiptReviewNote ? `: ${receiptReviewNote}` : "؛ رسید دیگری بارگذاری کنید."}</p>}
              <label className="mt-2 block">
                <span className="mb-1 block">تصویر یا PDF رسید (حداکثر ۵ مگابایت)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full text-xs" />
              </label>
              <button type="button" onClick={() => void uploadReceipt()} disabled={!file || busy} className="mt-2 rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {busy ? "در حال بارگذاری…" : "بارگذاری رسید"}
              </button>
            </>
          )}
        </div>
      )}

      {message && <p role={message.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-xs leading-6 ${message.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>{message.text}</p>}
    </div>
  );
}
