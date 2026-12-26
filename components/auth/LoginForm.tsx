"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./LoginForm.module.css";

type Mode = "otp" | "password";
type Status = { type: "ok" | "err" | "info"; text: string };

/* شمارهٔ آخرین ورود در همین مرورگر نگه داشته می‌شود تا دفعهٔ بعد فقط کد پیامکی لازم باشد */
const LAST_PHONE_KEY = "tart_last_phone";
const OTP_LENGTH = 6;

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

function normalizePhone(value: string): string {
  return normalizeDigits(value)
    .replace(/[\s-()]/g, "")
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

function isValidPhone(value: string): boolean {
  return /^09\d{9}$/.test(value);
}

function getLoginDestination(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next?.startsWith("/")) return "/account";
  const destination = new URL(next, window.location.origin);
  if (destination.origin !== window.location.origin) return "/account";
  return `${destination.pathname}${destination.search}${destination.hash}`;
}

function replayShake(element: HTMLElement | null) {
  if (!element) return;
  element.classList.remove(styles.shake);
  void element.offsetWidth;
  element.classList.add(styles.shake);
  window.setTimeout(() => element.classList.remove(styles.shake), 460);
}

export default function LoginForm({ initialReferralCode = "" }: { initialReferralCode?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("otp");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [stage, setStage] = useState<"input" | "code">("input");
  const [status, setStatus] = useState<Status | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [success, setSuccess] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  const phoneWrapRef = useRef<HTMLLabelElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpRowRef = useRef<HTMLDivElement | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const verifyingRef = useRef(false);
  const successRef = useRef(false);

  const counting = resendIn > 0;
  const code = useMemo(() => digits.join(""), [digits]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_PHONE_KEY);
      if (saved) setPhone((current) => current || saved);
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }, []);

  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setResendIn((value) => (value > 1 ? value - 1 : 0)), 1000);
    return () => window.clearInterval(timer);
  }, [counting]);

  function rememberPhone(value: string) {
    const clean = value.trim();
    if (!clean) return;
    try {
      localStorage.setItem(LAST_PHONE_KEY, clean);
    } catch {
      /* حالت خصوصی مرورگر */
    }
  }

  const post = async (url: string, body: unknown) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    return (await response.json()) as { ok: boolean; message?: string; sent?: boolean; devCode?: string; isNew?: boolean };
  };

  function focusOtp(index = 0) {
    window.setTimeout(() => otpRefs.current[index]?.focus(), 80);
  }

  function finishLogin() {
    const destination = getLoginDestination();
    router.push(destination);
    router.refresh();
  }

  async function requestOtp() {
    if (busy) return;
    setStatus(null);
    setPhoneError(null);
    const cleanPhone = normalizePhone(phone);
    if (!isValidPhone(cleanPhone)) {
      setPhoneError("شمارهٔ موبایل معتبر نیست؛ با ۰۹ شروع شود و ۱۱ رقم باشد.");
      replayShake(phoneWrapRef.current);
      if (stage === "input") phoneInputRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const result = await post("/api/auth/otp/request", { phone: cleanPhone });
      if (!result.ok) {
        setStatus({ type: "err", text: result.message ?? "خطا در ارسال کد." });
        if (stage === "input") replayShake(phoneWrapRef.current);
        else setResendIn(0);
        return;
      }
      setPhoneError(null);
      setPhone(cleanPhone);
      setStage("code");
      setSuccess(false);
      successRef.current = false;
      setVerifying(false);
      verifyingRef.current = false;
      setDigits(Array(OTP_LENGTH).fill(""));
      setResendIn(60);
      rememberPhone(cleanPhone);
      const text = result.devCode ? `${result.message} کد توسعه: ${result.devCode}` : result.message ?? "";
      setStatus({ type: "info", text });
      focusOtp(0);
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید." });
      if (stage === "input") replayShake(phoneWrapRef.current);
    } finally {
      setBusy(false);
    }
  }

  function failCode(message: string) {
    setVerifying(false);
    verifyingRef.current = false;
    setStatus({ type: "err", text: message });
    replayShake(otpRowRef.current);
    setDigits(Array(OTP_LENGTH).fill(""));
    focusOtp(0);
  }

  async function verifyCode(codeValue: string) {
    if (verifyingRef.current || successRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setStatus(null);
    try {
      const result = await post("/api/auth/otp/verify", {
        phone: normalizePhone(phone),
        code: codeValue,
        referralCode
      });
      if (!result.ok) {
        failCode(result.message ?? "تأیید ناموفق بود.");
        return;
      }
      successRef.current = true;
      setSuccess(true);
      window.setTimeout(finishLogin, 950);
    } catch {
      failCode("ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید.");
    }
  }

  /* با کامل‌شدن ۶ رقم، کد به‌صورت خودکار بررسی می‌شود */
  useEffect(() => {
    if (mode !== "otp" || stage !== "code" || success) return;
    if (code.length !== OTP_LENGTH) return;
    if (busy || verifying) return;
    void verifyCode(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, stage, mode, busy, verifying, success]);

  function setDigitAt(index: number, value: string) {
    if (verifying || success) return;
    setDigits((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  }

  function handleDigitChange(index: number, event: ChangeEvent<HTMLInputElement>) {
    if (verifying || success) return;
    const raw = normalizeDigits(event.target.value).replace(/\D/g, "");
    if (!raw) {
      setDigitAt(index, "");
      return;
    }
    if (raw.length > 1) {
      /* چسباندن یا تایپ سریع چند رقم: از همین خانه به بعد پر می‌شود */
      setDigits((current) => {
        const next = [...current];
        for (let offset = 0; offset < raw.length && index + offset < OTP_LENGTH; offset += 1) {
          next[index + offset] = raw[offset];
        }
        return next;
      });
      const lastFilled = Math.min(OTP_LENGTH - 1, index + raw.length);
      window.setTimeout(() => otpRefs.current[lastFilled]?.focus(), 20);
      return;
    }
    setDigitAt(index, raw);
    if (index < OTP_LENGTH - 1) window.setTimeout(() => otpRefs.current[index + 1]?.focus(), 20);
  }

  function handleDigitKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      if (digits[index]) {
        event.preventDefault();
        setDigitAt(index, "");
        return;
      }
      if (index > 0) {
        event.preventDefault();
        setDigitAt(index - 1, "");
        otpRefs.current[index - 1]?.focus();
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (verifying || success) return;
    const pasted = normalizeDigits(event.clipboardData.getData("text")).replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    setDigits(() => {
      const next = Array(OTP_LENGTH).fill("");
      pasted.split("").forEach((digit, index) => {
        next[index] = digit;
      });
      return next;
    });
    const focusIndex = Math.min(OTP_LENGTH - 1, pasted.length);
    window.setTimeout(() => otpRefs.current[pasted.length >= OTP_LENGTH ? OTP_LENGTH - 1 : focusIndex]?.focus(), 20);
  }

  function changePhone() {
    setStage("input");
    setDigits(Array(OTP_LENGTH).fill(""));
    setStatus(null);
    setPhoneError(null);
    setResendIn(0);
    setSuccess(false);
    successRef.current = false;
    setVerifying(false);
    verifyingRef.current = false;
    window.setTimeout(() => phoneInputRef.current?.focus(), 80);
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
      finishLogin();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setStatus(null);
    setPhoneError(null);
    if (next === "otp") {
      setStage("input");
      setDigits(Array(OTP_LENGTH).fill(""));
      setSuccess(false);
      successRef.current = false;
      setVerifying(false);
      verifyingRef.current = false;
    }
  }

  function submitOtpForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage === "input") {
      void requestOtp();
      return;
    }
    if (code.length === OTP_LENGTH && !verifying && !success) void verifyCode(code);
  }

  return (
    <div className={styles.shell}>
      <div className={styles.tabs} role="tablist" aria-label="روش ورود">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "otp"}
          onClick={() => switchMode("otp")}
          className={`${styles.tab} ${mode === "otp" ? styles.tabActive : styles.tabIdle}`}
        >
          ورود با کد پیامکی
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          onClick={() => switchMode("password")}
          className={`${styles.tab} ${mode === "password" ? styles.tabActive : styles.tabIdle}`}
        >
          ورود با رمز عبور
        </button>
      </div>

      {status && (
        <p
          role={status.type === "err" ? "alert" : "status"}
          aria-live="polite"
          className={`${styles.status} ${status.type === "err" ? styles.statusErr : status.type === "ok" ? styles.statusOk : styles.statusInfo}`}
        >
          {status.text}
        </p>
      )}

      {mode === "otp" ? (
        <div className={styles.card}>
          {success ? (
            <div className={styles.success} role="status" aria-live="assertive">
              <span className={styles.successRing} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={styles.successCheck}>
                  <path d="m5 12.5 4.2 4.2L19 7" />
                </svg>
              </span>
              <p className={styles.successTitle}>ورود تأیید شد</p>
              <p className={styles.successHint}>در حال رفتن به حساب کاربری شما…</p>
            </div>
          ) : stage === "input" ? (
            <form onSubmit={submitOtpForm} className="space-y-4">
              <label ref={phoneWrapRef} className={styles.label}>
                <span className={styles.labelText}>شمارهٔ موبایل</span>
                <input
                  ref={phoneInputRef}
                  type="tel"
                  name="phone"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="send"
                  dir="ltr"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  aria-invalid={Boolean(phoneError)}
                  aria-describedby={phoneError ? "login-phone-error" : undefined}
                  className={`${styles.input} text-left ${phoneError ? styles.inputError : ""}`}
                  required
                />
              </label>
              {phoneError && (
                <p id="login-phone-error" role="alert" className="rounded-2xl bg-tart-red/8 px-3.5 py-2.5 text-right text-xs leading-6 text-tart-red-dark">
                  {phoneError}
                </p>
              )}
              <p className={styles.hint}>
                اگر حساب نداشته باشید، با همین کد ثبت‌نام می‌کنید؛ می‌توانید نام‌تان را در گام بعد بنویسید.
              </p>
              <button type="submit" disabled={busy} className={styles.primary}>
                {busy ? (
                  <>
                    <span className={`${styles.spinner}`} aria-hidden="true" />
                    در حال ارسال کد…
                  </>
                ) : (
                  "دریافت کد تأیید"
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={submitOtpForm} className={styles.codePanel}>
              <div className={styles.sentTo}>
                <p className={styles.sentToText}>
                  کد ۶ رقمی به این شماره پیامک شد
                  <strong dir="ltr">{phone}</strong>
                </p>
              </div>

              <div
                ref={otpRowRef}
                className={styles.otpRow}
                onPaste={handlePaste}
                role="group"
                aria-label="کد ۶ رقمی پیامک‌شده"
              >
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      otpRefs.current[index] = element;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    dir="ltr"
                    maxLength={1}
                    value={digit}
                    disabled={verifying || success}
                    onChange={(event) => handleDigitChange(index, event)}
                    onKeyDown={(event) => handleDigitKeyDown(index, event)}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label={`رقم ${(index + 1).toLocaleString("fa-IR")} کد`}
                    aria-invalid={status?.type === "err"}
                    className={`${styles.otpBox} ${digit ? styles.otpBoxFilled : ""} ${status?.type === "err" ? styles.otpBoxError : ""}`}
                  />
                ))}
              </div>

              <label className={`${styles.label} ${styles.referralField}`}>
                <span className={styles.labelText}>کد معرف دوست (اختیاری — برای ثبت‌نام)</span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={30}
                  value={referralCode}
                  disabled={verifying || success}
                  onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                  placeholder="مثلاً AB12CDE"
                  className={`${styles.input} text-left font-latin`}
                />
                <small className={styles.hint}>
                  اگر دوست‌تان کد معرف دارد، همین‌جا وارد کنید تا تخفیف اولین سفارش برای حساب جدید شما ثبت شود.
                </small>
              </label>

              <div className={styles.otpActions}>
                <button
                  type="button"
                  onClick={() => void requestOtp()}
                  disabled={busy || counting || verifying}
                  className={`${styles.textButton} ${styles.resend}`}
                >
                  {busy
                    ? "در حال ارسال…"
                    : counting
                      ? `ارسال دوبارهٔ کد تا ${resendIn.toLocaleString("fa-IR")} ثانیه`
                      : "ارسال دوبارهٔ کد پیامکی"}
                </button>
                <button
                  type="button"
                  onClick={changePhone}
                  disabled={verifying}
                  className={`${styles.textButton} ${styles.muted}`}
                >
                  تغییر شماره
                </button>
              </div>

              <button type="submit" disabled={verifying || code.length < OTP_LENGTH} className={`${styles.primary} mt-4`}>
                {verifying ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />
                    در حال بررسی کد…
                  </>
                ) : (
                  "ورود"
                )}
              </button>
            </form>
          )}
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void loginPassword();
          }}
          className={styles.card}
        >
          <div className="space-y-4">
            <label className={styles.label}>
              <span className={styles.labelText}>شمارهٔ موبایل</span>
              <input
                type="tel"
                name="phone"
                inputMode="numeric"
                autoComplete="tel"
                dir="ltr"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                className={`${styles.input} text-left`}
                required
              />
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>رمز عبور</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                dir="ltr"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={`${styles.input} text-left`}
                required
              />
            </label>
            <button type="submit" disabled={busy} className={styles.primary}>
              {busy ? "لطفاً صبر کنید…" : "ورود"}
            </button>
          </div>
        </form>
      )}

      <p className="mt-4 text-center text-xs">
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">
          رمز عبور را فراموش کرده‌اید؟ بازیابی با کد پیامکی
        </Link>
      </p>
    </div>
  );
}
