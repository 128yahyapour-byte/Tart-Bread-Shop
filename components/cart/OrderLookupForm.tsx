"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** یکدست‌سازی شمارهٔ سفارش: ارقام فارسی/عربی به لاتین، حذف فاصله و حروف کوچک به بزرگ */
function normalizeOrderNumber(input: string): string {
  return input
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/\s+/g, "")
    .toUpperCase();
}

export default function OrderLookupForm() {
  const router = useRouter();
  const [orderNumber, setOrderNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = normalizeOrderNumber(orderNumber);
    if (code.length < 6) {
      setError("شمارهٔ سفارش را کامل وارد کنید؛ مثل NT-1403-1234.");
      return;
    }
    setError(null);
    setBusy(true);
    router.push(`/orders/${encodeURIComponent(code)}`);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">شمارهٔ سفارش</span>
        <input
          value={orderNumber}
          onChange={(event) => setOrderNumber(event.target.value)}
          dir="ltr"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="NT-1403-1234"
          className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left font-latin text-sm"
          required
        />
      </label>
      {error && <p role="alert" className="rounded-xl bg-tart-red/8 p-3 text-sm leading-7 text-tart-red-dark">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-tart-red py-3.5 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
      >
        {busy ? "در حال باز کردن…" : "دیدن وضعیت سفارش"}
      </button>
    </form>
  );
}
