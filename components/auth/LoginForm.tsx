"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "otp" | "password";

/* شمارهٔ آخرین ورود در همین مرورگر نگه داشته می‌شود تا دفعهٔ بعد فقط کد پیامکی لازم باشد */
const LAST_PHONE_KEY = "tart_last_phone";

function getLoginDestination(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next?.startsWith("/")) return "/account";
  const destination = new URL(next, window.location.origin);
  if (destination.origin !== window.location.origin) return "/account";
  return `${destination.pathname}${destination.search}${destination.hash}`;
}

export default function LoginForm({ initialReferralCode = "" }: { initialReferralCode?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("otp");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [password, setPassword] = useState("");
  const [stage, setStage] = useState<"input" | "code">("input");
  const [status, setStatus] = useState<{ type: "ok" | "err" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const counting = resendIn > 0;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_PHONE_KEY);
      if (saved) setPhone((current) => current || saved);
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }, []);

  function rememberPhone(value: string) {
    const clean = value.trim();
    if (!clean) return;
    try {
      localStorage.setItem(LAST_PHONE_KEY, clean);
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }

  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setResendIn((value) => (value > 1 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [counting]);

  const post = async (url: string, body: unknown) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return (await response.json()) as { ok: boolean; message?: string; sent?: boolean; devCode?: string; isNew?: boolean };
  };

  async function requestOtp() {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await post("/api/auth/otp/request", { phone });
      if (!result.ok) {
        setStatus({ type: "err", text: result.message ?? "خطا در ارسال کد." });
        return;
      }
      setStage("code");
      setResendIn(60);
      rememberPhone(phone);
      const text = result.devCode ? `${result.message} کد توسعه: ${result.devCode}` : result.message ?? "";
      setStatus({ type: "info", text });
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await post("/api/auth/otp/verify", { phone, code, referralCode });
      if (!result.ok) {
        setStatus({ type: "err", text: result.message ?? "تأیید ناموفق بود." });
        return;
      }
      router.push(getLoginDestination());
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  async function loginPassword() {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await post("/api/auth/login-password", { phone, password });
      if (!result.ok) {
        setStatus({ type: "err", text: result.message ?? "ورود ناموفق بود." });
        return;
      }
      rememberPhone(phone);
      router.push(getLoginDestination());
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-6 flex rounded-full border border-tart-charcoal/10 bg-white p-1 text-sm font-bold">
        <button
          type="button"
          onClick={() => { setMode("otp"); setStage("input"); setStatus(null); }}
          className={`min-h-12 flex-1 rounded-full px-4 py-2.5 transition ${mode === "otp" ? "bg-tart-red text-white" : "text-tart-muted"}`}
        >
          ورود با کد پیامکی
        </button>
        <button
          type="button"
          onClick={() => { setMode("password"); setStatus(null); }}
          className={`min-h-12 flex-1 rounded-full px-4 py-2.5 transition ${mode === "password" ? "bg-tart-red text-white" : "text-tart-muted"}`}
        >
          ورود با رمز عبور
        </button>
      </div>

      {status && (
        <p
          role="status"
          className={`mb-4 rounded-2xl px-4 py-3 text-sm leading-7 ${
            status.type === "err"
              ? "bg-tart-red/8 text-tart-red-dark"
              : status.type === "ok"
                ? "bg-tart-green/10 text-tart-green"
                : "bg-tart-gold/10 text-tart-brown"
          }`}
        >
          {status.text}
        </p>
      )}

      {mode === "otp" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (stage === "input") void requestOtp();
            else void verifyOtp();
          }}
          className="space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          {stage === "input" ? (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">شمارهٔ موبایل</span>
                <input
                  type="tel"
                  name="phone"
                  inputMode="numeric"
                  autoComplete="tel"
                  enterKeyHint="send"
                  dir="ltr"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left"
                  required
                />
              </label>
              <p className="text-xs leading-6 text-tart-muted">
                اگر حساب نداشته باشید، با همین کد ثبت‌نام می‌کنید؛ می‌توانید نام‌تان را در گام بعد بنویسید.
              </p>
            </>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">کد ۶ رقمی پیامک‌شده</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  dir="ltr"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="۱۲۳۴۵۶"
                  className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-center font-nums text-lg tracking-[0.4em]"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">کد معرف دوست (اختیاری — برای ثبت‌نام)</span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={30}
                  value={referralCode}
                  onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                  placeholder="مثلاً AB12CDE"
                  className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left font-latin"
                />
                <small className="mt-1 block text-xs leading-6 text-tart-muted">
                  اگر دوست‌تان کد معرف دارد، همین‌جا وارد کنید تا تخفیف اولین سفارش برای حساب جدید شما ثبت شود.
                </small>
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void requestOtp()}
                  disabled={busy || counting}
                  className="min-h-11 text-xs font-bold text-tart-red-dark disabled:text-tart-muted"
                >
                  {counting ? `ارسال دوبارهٔ کد تا ${resendIn.toLocaleString("fa-IR")} ثانیه` : "ارسال دوبارهٔ کد پیامکی"}
                </button>
                <button type="button" onClick={() => { setStage("input"); setCode(""); setStatus(null); }} className="min-h-11 text-xs font-bold text-tart-muted">
                  تغییر شماره
                </button>
              </div>
            </>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-tart-red py-3.5 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
          >
            {busy ? "لطفاً صبر کنید…" : stage === "input" ? "دریافت کد تأیید" : "ورود"}
          </button>
        </form>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void loginPassword();
          }}
          className="space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">شمارهٔ موبایل</span>
            <input
              type="tel"
              name="phone"
              inputMode="numeric"
              autoComplete="tel"
              dir="ltr"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="۰۹۱۲۳۴۵۶۷۸۹"
              className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left"
              required
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">رمز عبور</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left"
              required
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-tart-red py-3.5 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
          >
            {busy ? "لطفاً صبر کنید…" : "ورود"}
          </button>
        </form>
      )}

      <p className="mt-4 text-center text-xs">
        <a href="/forgot-password" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">
          رمز عبور را فراموش کرده‌اید؟ بازیابی با کد پیامکی
        </a>
      </p>
    </div>
  );
}
