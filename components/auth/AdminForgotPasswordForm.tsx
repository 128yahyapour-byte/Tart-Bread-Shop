"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminForgotPasswordForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [stage, setStage] = useState<"input" | "confirm">("input");
  const [status, setStatus] = useState<{ type: "ok" | "err" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setStatus(null);
    const url = stage === "input" ? "/api/auth/admin/reset" : "/api/auth/admin/reset/confirm";
    const body = stage === "input" ? { phone } : { phone, code, password };
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = (await response.json()) as { ok: boolean; message?: string; sent?: boolean; devCode?: string };
    setBusy(false);
    if (!result.ok) {
      setStatus({ type: "err", text: result.message ?? "خطا؛ دوباره تلاش کنید." });
      return;
    }
    if (stage === "input") {
      setStage("confirm");
      setStatus({
        type: "info",
        text: result.devCode ? `${result.message} کد توسعه: ${result.devCode}` : result.message ?? ""
      });
    } else {
      setStatus({ type: "ok", text: result.message ?? "رمز تغییر کرد." });
      window.setTimeout(() => {
        router.push("/admin/login");
        router.refresh();
      }, 1600);
    }
  }

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left";
  const labelClass = "mb-1.5 block text-right text-xs font-bold text-[#4a423a]";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="w-full space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 text-right shadow-[0_4px_24px_rgba(26,26,26,.05)]"
    >
      {status && (
        <p
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm leading-7 ${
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
      <label className="block">
        <span className={labelClass}>شمارهٔ موبایل ثبت‌شدهٔ مدیر</span>
        <input
          type="tel"
          inputMode="numeric"
          dir="ltr"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="۰۹۳۵۸۴۲۴۴۰۲"
          disabled={stage === "confirm"}
          className={`${inputClass} disabled:opacity-70`}
          required
        />
      </label>
      {stage === "confirm" && (
        <>
          <label className="block">
            <span className={labelClass}>کد بازیابی ۶ رقمی پیامک‌شده</span>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-center font-nums text-lg tracking-[0.4em]"
              required
            />
          </label>
          <label className="block">
            <span className={labelClass}>رمز عبور جدید</span>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
              required
            />
            <small className="mt-1 block text-[11px] leading-6 text-tart-muted">
              حداقل ۱۰ نویسه، یک حرف بزرگ و کوچک انگلیسی، یک رقم و یک نماد (مثل !@#).
            </small>
          </label>
        </>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-tart-red py-3.5 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
      >
        {busy ? "لطفاً صبر کنید…" : stage === "input" ? "ارسال کد بازیابی پیامکی" : "تغییر رمز عبور"}
      </button>
    </form>
  );
}
