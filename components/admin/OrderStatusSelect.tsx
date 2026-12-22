"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmAction } from "@/components/admin/AdminConfirm";

const statusOptions: { value: string; label: string }[] = [
  { value: "new", label: "جدید" },
  { value: "confirmed", label: "تأییدشده" },
  { value: "baking", label: "در حال پخت" },
  { value: "ready", label: "آمادهٔ تحویل" },
  { value: "out_for_delivery", label: "در مسیر ارسال" },
  { value: "delivered", label: "تحویل‌شده" }
];

/**
 * تغییر وضعیت سفارش مستقیم از فهرست سفارش‌ها؛ لغو و برگشت چون دلیل لازم دارند
 * از صفحهٔ جزئیات سفارش انجام می‌شود.
 */
export default function OrderStatusSelect({
  orderId,
  orderNumber,
  status
}: {
  orderId: string;
  orderNumber: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function change(next: string) {
    if (!next || next === status) return;
    const label = statusOptions.find((option) => option.value === next)?.label ?? next;
    if (!(await confirmAction(`وضعیت سفارش «${orderNumber}» به «${label}» تغییر کند؟ پیامک وضعیت هم برای مشتری ارسال می‌شود.`))) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next })
      });
      const result = await response.json();
      setMessage({ ok: Boolean(result.ok), text: result.message ?? "تغییر وضعیت انجام نشد." });
      if (result.ok) router.refresh();
    } catch {
      setMessage({ ok: false, text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <select
        value={statusOptions.some((option) => option.value === status) ? status : ""}
        disabled={busy}
        aria-label={`تغییر وضعیت سفارش ${orderNumber}`}
        onChange={(event) => void change(event.target.value)}
        className="w-36 rounded-lg border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-[10px] font-bold text-tart-charcoal disabled:opacity-50"
      >
        {statusOptions.some((option) => option.value === status) ? null : (
          <option value="">{status === "cancelled" ? "لغوشده" : status === "returned" ? "برگشتی" : status}</option>
        )}
        {statusOptions.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {message && (
        <p role="status" className={`max-w-40 text-[9px] leading-4 ${message.ok ? "text-tart-green" : "text-tart-red-dark"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
