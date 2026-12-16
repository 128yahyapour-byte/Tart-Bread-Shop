"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart, type CartItem } from "@/components/cart/CartProvider";

interface UnavailableItem {
  name: string;
  quantity: number;
  reason: string;
}

interface AdjustedItem {
  name: string;
  message: string;
}

export default function ReorderOrderButton({ orderId }: { orderId: string }) {
  const { replace, ready } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<{
    items: CartItem[];
    unavailable: UnavailableItem[];
    adjusted: AdjustedItem[];
  } | null>(null);

  async function reorder() {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    setReport(null);

    try {
      const response = await fetch(`/api/account/orders/${encodeURIComponent(orderId)}/reorder`, {
        method: "POST",
        cache: "no-store"
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setError(result?.message ?? "بازسازی سبد انجام نشد؛ دوباره تلاش کنید.");
        return;
      }

      const items = Array.isArray(result.items) ? result.items as CartItem[] : [];
      const unavailable = Array.isArray(result.unavailable) ? result.unavailable as UnavailableItem[] : [];
      const adjusted = Array.isArray(result.adjusted) ? result.adjusted as AdjustedItem[] : [];
      replace(items);
      setReport({ items, unavailable, adjusted });
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full sm:w-auto">
      <button
        type="button"
        onClick={() => void reorder()}
        disabled={!ready || busy}
        className="rounded-full border border-tart-red/30 bg-white px-4 py-2 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/5 disabled:cursor-not-allowed disabled:opacity-55"
      >
        {busy ? "در حال بازسازی…" : "سفارش دوباره"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs leading-6 text-tart-red-dark">{error}</p>}
      {report && (
        <div role="status" className="mt-3 rounded-xl bg-tart-cream p-3 text-xs leading-6">
          <p className="font-bold">
            {report.items.length
              ? "سبد با قیمت‌های فعلی بازسازی شد؛ پیش از ثبت، تحویل و پرداخت را در تسویه تأیید کنید."
              : "هیچ‌یک از اقلام این سفارش در حال حاضر به سبد افزوده نشد."}
          </p>
          {report.adjusted.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-tart-muted">
              {report.adjusted.map((item, index) => <li key={`${item.name}-${index}`}>{item.name}: {item.message}</li>)}
            </ul>
          )}
          {report.unavailable.length > 0 && (
            <div className="mt-2">
              <p className="font-bold text-tart-red-dark">این اقلام افزوده نشدند یا تعدادشان محدود شد:</p>
              <ul className="list-inside list-disc text-tart-muted">
                {report.unavailable.map((item, index) => (
                  <li key={`${item.name}-${index}`}>
                    {item.name}{item.quantity > 0 ? ` (${item.quantity.toLocaleString("fa-IR")} عدد)` : ""}: {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.items.length > 0 && (
            <Link href="/cart" className="mt-3 inline-flex rounded-full bg-tart-red px-4 py-2 font-bold text-white transition hover:bg-tart-red-dark">
              دیدن سبد خرید
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
