import { confirmAction } from "@/components/admin/AdminConfirm";

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface RemindersResult {
  ok: boolean;
  message?: string;
  reminded?: number;
  missed?: number;
  total?: number;
  tomorrow?: string;
}

/** دکمهٔ «یادآوری سفارش‌های فردا» در فهرست سفارش‌های پنل مدیریت */
export default function OrderRemindersButton({ tomorrowLabel }: { tomorrowLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RemindersResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!(await confirmAction(`برای همهٔ سفارش‌های تحویل ${tomorrowLabel} یادآوری ارسال شود؟ هر سفارش فقط یک‌بار یادآوری می‌گیرد.`))) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/admin/orders/reminders", { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? "ارسال یادآوری انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setResult(data as RemindersResult);
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-1">
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
          <path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6Z" />
          <path d="M10.3 19a2 2 0 0 0 3.4 0" />
        </svg>
        {busy ? "در حال ارسال یادآوری…" : "یادآوری سفارش‌های فردا"}
      </button>
      {result?.ok && (
        <p role="status" className="max-w-72 rounded-xl bg-tart-green/10 px-3 py-1.5 text-[10px] leading-5 text-tart-green">
          یادآوری برای {result.tomorrow} فرستاده شد؛ یادآوری‌شده: {result.reminded}، جامانده: {result.missed} از {result.total} سفارش.
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-72 rounded-xl bg-tart-red/8 px-3 py-1.5 text-[10px] leading-5 text-tart-red-dark">
          {error}
        </p>
      )}
    </div>
  );
}
