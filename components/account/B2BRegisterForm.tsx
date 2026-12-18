"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

function normalizePhone(input: string): string {
  return String(input ?? "")
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .replace(/[\s-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

const inputClass = "mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm";
const labelClass = "block text-xs font-bold text-[#4a423a]";

export default function B2BRegisterForm({ initialPhone = "" }: { initialPhone?: string }) {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [phone, setPhone] = useState(initialPhone);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"input" | "code">("input");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err" | "info"; text: string } | null>(null);

  const normalizedPhone = normalizePhone(phone);

  function validate(requireCode: boolean): string | null {
    if (businessName.trim().length < 2) return "نام کسب‌وکار را وارد کنید.";
    if (businessType.trim().length < 2) return "نوع کسب‌وکار را وارد کنید.";
    if (licenseNumber.trim().length < 2) return "شمارهٔ مجوز را وارد کنید.";
    if (!/^09\d{9}$/.test(normalizedPhone)) return "شمارهٔ موبایل معتبر نیست؛ ۱۱ رقم و با ۰۹ شروع شود.";
    if (address.trim().length < 10) return "نشانی کسب‌وکار را کامل‌تر بنویسید.";
    if (requireCode && !/^\d{6}$/.test(code.replace(/[^0-9]/g, ""))) return "کد ۶ رقمی پیامک‌شده را کامل وارد کنید.";
    return null;
  }

  async function requestOtp() {
    if (busy) return;
    const error = validate(false);
    if (error) {
      setStatus({ type: "err", text: error });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: normalizedPhone })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "خطا در ارسال کد تأیید؛ دوباره تلاش کنید." });
        return;
      }
      setStage("code");
      setCode("");
      const text = result.devCode
        ? `${result.message} کد توسعه: ${result.devCode}`
        : result.message ?? "کد تأیید پیامک شد. تا ۲ دقیقه اعتبار دارد.";
      setStatus({ type: "info", text });
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  async function register() {
    if (busy) return;
    const error = validate(true);
    if (error) {
      setStatus({ type: "err", text: error });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/b2b/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim(),
          businessType: businessType.trim(),
          licenseNumber: licenseNumber.trim(),
          phone: normalizedPhone,
          address: address.trim(),
          code: code.replace(/[^0-9]/g, "")
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "ثبت‌نام خریدار عمده انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      router.push("/account/b2b");
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-xl text-right">
      <div className="mb-5 rounded-2xl border border-tart-gold/35 bg-tart-gold/10 px-4 py-3 text-xs leading-7 text-tart-brown">
        <strong className="block text-sm">مزایای خرید عمده</strong>
        قیمت عمده از چند نانوایی کاشمر، حداقل تعداد عمده، دریافت حضوری یا ارسال با پیک، کد پیگیری و پیگیری روند وضعیت سفارش.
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

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (stage === "input") void requestOtp();
          else void register();
        }}
        className="space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <label className={labelClass}>
          نام کسب‌وکار
          <input
            value={businessName}
            onChange={(event) => setBusinessName(event.target.value)}
            maxLength={160}
            autoComplete="organization"
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          نوع کسب‌وکار
          <input
            value={businessType}
            onChange={(event) => setBusinessType(event.target.value)}
            maxLength={80}
            placeholder="مثلاً سوپرمارکت، رستوران، نانوایی"
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          شمارهٔ مجوز
          <input
            value={licenseNumber}
            onChange={(event) => setLicenseNumber(event.target.value)}
            maxLength={60}
            placeholder="شمارهٔ مجوز بهداشتی یا صنفی"
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          تلفن (شمارهٔ موبایل برای ورود و کد پیامکی)
          <input
            type="tel"
            inputMode="numeric"
            dir="ltr"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            maxLength={20}
            autoComplete="tel"
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            required
            className={`${inputClass} text-left`}
          />
        </label>

        <label className={labelClass}>
          نشانی کسب‌وکار
          <textarea
            rows={2}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            maxLength={500}
            autoComplete="street-address"
            required
            className={inputClass}
          />
        </label>

        {stage === "code" && (
          <>
            <label className={labelClass}>
              کد ۶ رقمی پیامک‌شده
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="۱۲۳۴۵۶"
                required
                className={`${inputClass} text-center font-nums text-lg tracking-[0.4em]`}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setStage("input");
                setCode("");
                setStatus(null);
              }}
              className="text-xs font-bold text-tart-red-dark"
            >
              تغییر شماره / کد جدید
            </button>
          </>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-tart-red py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-60"
        >
          {busy ? "لطفاً صبر کنید…" : stage === "input" ? "دریافت کد تأیید" : "ثبت‌نام و ورود"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs leading-6 text-tart-muted">
        قبلاً حساب دارید؟{" "}
        <Link href="/login?next=/account/b2b" className="font-bold text-tart-red-dark">
          ورود با شمارهٔ موبایل
        </Link>
      </p>
    </div>
  );
}
