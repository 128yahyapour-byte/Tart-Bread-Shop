"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * شارژ دستی و ثبت بازگشت وجه روی کیف پول مشتری — فقط مدیر و بالاتر (گارد سرور).
 * هر تراکنش در دفتر customer_wallet_transactions و در audit log ثبت می‌شود.
 */
export default function WalletAdmin({
  customerId,
  balance
}: {
  customerId: string;
  balance: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function post(entryType: "charge" | "refund") {
    const value = Math.trunc(Number(amount));
    if (!Number.isFinite(value) || value <= 0) {
      setStatus({ type: "err", text: "مبلغ را به تومان و بزرگ‌تر از صفر وارد کنید." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/customers/${customerId}/wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryType, amount: value, description })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setStatus({ type: "err", text: result.message ?? "ثبت تراکنش انجام نشد." });
        return;
      }
      setStatus({ type: "ok", text: result.message });
      setAmount("");
      setDescription("");
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">کیف پول</h2>
        <strong className="font-nums text-sm text-tart-red-dark">{balance.toLocaleString("fa-IR")} تومان</strong>
      </div>
      {status && (
        <p role="status" className={`mt-3 rounded-xl px-3 py-2 text-xs leading-6 ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">مبلغ (تومان)</span>
        <input
          type="number"
          min={0}
          step={1000}
          inputMode="numeric"
          dir="ltr"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left font-nums text-sm"
        />
      </label>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">توضیح (اختیاری)</span>
        <input
          value={description}
          maxLength={300}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="مثلاً بازگشت وجه سفارش NT-…"
          className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm"
        />
      </label>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => void post("charge")}
          disabled={busy}
          className="flex-1 rounded-full bg-tart-red px-4 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
        >
          {busy ? "…" : "شارژ کیف پول"}
        </button>
        <button
          type="button"
          onClick={() => void post("refund")}
          disabled={busy}
          className="flex-1 rounded-full border border-tart-charcoal/15 px-4 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-60"
        >
          {busy ? "…" : "ثبت بازگشت وجه"}
        </button>
      </div>
      <p className="mt-3 text-[10px] leading-5 text-tart-muted">
        شارژ دستی و بازگشت وجه فقط با نقش مدیر و بالاتر؛ هر تراکنش در دفتر کیف پول و گزارش حسابرسی ثبت می‌شود.
      </p>
    </div>
  );
}
