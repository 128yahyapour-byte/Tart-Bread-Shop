"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/**
 * ورود پیک موتوری به پنل اختصاصی: شمارهٔ ثبت‌شده در مدیریت، سپس کد پیامکی ۶ رقمی.
 * نشست پس از ورود تنها سفارش‌های سپرده‌شده به همان پیک را نشان می‌دهد.
 */

type Notice = { type: "ok" | "err"; text: string };

const inputClass =
  "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm outline-none focus:border-tart-red/60";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

export default function CourierLogin() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  async function requestLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    setDevCode(null);
    try {
      const response = await fetch("/api/courier/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "درخواست کد انجام نشد.");
      setStep("code");
      setNotice({ type: "ok", text: result.message ?? "کد تأیید پیامک شد." });
      if (result.devCode) setDevCode(String(result.devCode));
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "درخواست کد انجام نشد." });
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/courier/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "تأیید کد انجام نشد.");
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "تأیید کد انجام نشد." });
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100dvh] bg-tart-cream px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mb-3 inline-flex rounded-full bg-tart-red px-4 py-1.5 text-[11px] font-extrabold text-tart-cream">
            نان تارت کاشمر
          </span>
          <h1 className="text-2xl font-extrabold text-tart-charcoal">پنل پیک موتوری</h1>
          <p className="mt-2 text-sm text-tart-muted">
            با شمارهٔ ثبت‌شدهٔ خود و کد پیامکی وارد شوید؛ فقط سفارش‌های سپرده‌شده به شما را می‌بینید.
          </p>
        </div>

        <div className="rounded-2xl border border-tart-charcoal/10 bg-white p-5 shadow-sm">
          {step === "phone" ? (
            <form onSubmit={requestLogin}>
              <label className={labelClass} htmlFor="courier-phone">
                شمارهٔ موبایل پیک
              </label>
              <input
                id="courier-phone"
                className={inputClass}
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0912…"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="mt-4 w-full rounded-xl bg-tart-red px-4 py-3 text-sm font-extrabold text-tart-cream transition hover:bg-tart-red-dark disabled:opacity-60"
              >
                {busy ? "در حال ارسال کد…" : "دریافت کد پیامکی"}
              </button>
            </form>
          ) : (
            <form onSubmit={verify}>
              <label className={labelClass} htmlFor="courier-code">
                کد تأیید ۶ رقمی
              </label>
              <input
                id="courier-code"
                className={`${inputClass} text-center tracking-[0.4em]`}
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
              />
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className="mt-4 w-full rounded-xl bg-tart-red px-4 py-3 text-sm font-extrabold text-tart-cream transition hover:bg-tart-red-dark disabled:opacity-60"
              >
                {busy ? "در حال بررسی…" : "ورود به پنل پیک"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setCode("");
                  setNotice(null);
                  setDevCode(null);
                }}
                className="mt-3 w-full rounded-xl border border-tart-charcoal/15 px-4 py-2.5 text-xs font-bold text-tart-brown"
              >
                تغییر شماره
              </button>
            </form>
          )}

          {devCode ? (
            <p className="mt-3 rounded-xl bg-tart-gold/15 px-3 py-2 text-center text-xs font-bold text-tart-brown" dir="ltr">
              کد تست: {devCode}
            </p>
          ) : null}

          {notice ? (
            <p
              className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold ${
                notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
              }`}
            >
              {notice.text}
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
