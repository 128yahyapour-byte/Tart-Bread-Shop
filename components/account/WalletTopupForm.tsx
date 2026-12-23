"use client";

import { useState, type FormEvent } from "react";
import { formatToman } from "@/lib/money";
import {
  WALLET_TOPUP_MAX,
  WALLET_TOPUP_MIN,
  WALLET_TOPUP_PRESETS
} from "@/lib/wallet-topup";

/** شارژ کیف پول مشتری با پرداخت آنلاین زرین‌پال */
export default function WalletTopupForm({ available }: { available: boolean }) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !available) return;
    const value = Math.trunc(Number(amount));
    if (!Number.isFinite(value) || value < WALLET_TOPUP_MIN) {
      setError("حداقل مبلغ شارژ کیف پول ۵۰٬۰۰۰ تومان است.");
      return;
    }
    if (value > WALLET_TOPUP_MAX) {
      setError("حداکثر مبلغ شارژ کیف پول ۵٬۰۰۰٬۰۰۰ تومان است.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value })
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.paymentUrl) {
        setError(result.message ?? "آغاز شارژ کیف پول انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      window.location.href = result.paymentUrl;
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = Number(amount);

  return (
    <section
      className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      aria-labelledby="wallet-topup-title"
    >
      <div>
        <p className="text-xs font-bold text-tart-red-dark">پرداخت آنلاین</p>
        <h2 id="wallet-topup-title" className="mt-1 text-lg font-extrabold">شارژ کیف پول</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">
          مبلغ دلخواه را انتخاب کنید و با درگاه زرین‌پال پرداخت کنید؛ پس از تأیید درگاه، مبلغ بی‌درنگ به ماندهٔ کیف پول اضافه می‌شود.
        </p>
      </div>

      {!available && (
        <p role="status" className="mt-4 rounded-xl bg-tart-gold/12 px-4 py-3 text-xs leading-6 text-tart-brown">
          درگاه پرداخت آنلاین پیکربندی نشده است؛ فعلاً شارژ کیف پول با پرداخت آنلاین در دسترس نیست.
        </p>
      )}

      <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-4">
        <fieldset disabled={!available || busy}>
          <legend className="mb-2 text-xs font-bold">مبلغ‌های آماده</legend>
          <div className="flex flex-wrap gap-2">
            {WALLET_TOPUP_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={chosen === preset}
                onClick={() => {
                  setAmount(String(preset));
                  setError("");
                }}
                className={`rounded-full border px-4 py-2 font-nums text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${chosen === preset ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
              >
                {formatToman(preset, false)}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">مبلغ دلخواه (تومان)</span>
          <input
            type="number"
            inputMode="numeric"
            dir="ltr"
            min={WALLET_TOPUP_MIN}
            max={WALLET_TOPUP_MAX}
            step={1000}
            value={amount}
            disabled={!available || busy}
            onChange={(event) => {
              setAmount(event.target.value);
              setError("");
            }}
            placeholder="مثلاً ۱۵۰۰۰۰"
            className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-left font-nums text-sm disabled:cursor-not-allowed disabled:opacity-50"
            required
          />
          <small className="mt-1 block text-[10px] text-tart-muted">
            حداقل {formatToman(WALLET_TOPUP_MIN, false)} تومان و حداکثر {formatToman(WALLET_TOPUP_MAX, false)} تومان.
          </small>
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!available || busy}
          className="w-full rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {!available ? "درگاه پرداخت در دسترس نیست" : busy ? "در حال انتقال به درگاه…" : "پرداخت و شارژ کیف پول"}
        </button>
      </form>
    </section>
  );
}
