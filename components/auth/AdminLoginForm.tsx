"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginForm({ next }: { next?: string } = {}) {
  const router = useRouter();
  const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mustChange, setMustChange] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function login() {
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/auth/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, password })
    });
    const result = await response.json();
    setBusy(false);
    if (!result.ok) {
      setStatus({ type: "err", text: result.message });
      return;
    }
    if (result.mustChangePassword) {
      setMustChange(true);
      setStatus({ type: "ok", text: "ورود موفق؛ برای امنیت، رمز عبور جدید تعیین کنید." });
    } else {
      router.push(destination);
      router.refresh();
    }
  }

  async function changePassword() {
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/auth/admin/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: password, newPassword })
    });
    const result = await response.json();
    setBusy(false);
    if (!result.ok) {
      setStatus({ type: "err", text: result.message });
      return;
    }
    router.push(destination);
    router.refresh();
  }

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left";
  const labelClass = "mb-1.5 block text-right text-xs font-bold text-[#4a423a]";

  if (mustChange) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void changePassword();
        }}
        className="w-full space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <h2 className="text-right text-lg font-extrabold">تعیین رمز عبور جدید</h2>
        <p className="rounded-xl bg-tart-gold/10 p-3 text-right text-xs leading-6 text-tart-brown">
          سیاست رمز: حداقل ۱۰ نویسه، یک حرف بزرگ و کوچک انگلیسی، یک رقم و یک نماد (مثل !@#).
        </p>
        {status && (
          <p role="status" className={`rounded-xl px-4 py-3 text-right text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
            {status.text}
          </p>
        )}
        <label className="block">
          <span className={labelClass}>رمز عبور فعلی</span>
          <input type="password" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} required />
        </label>
        <label className="block">
          <span className={labelClass}>رمز عبور جدید</span>
          <input type="password" dir="ltr" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={inputClass} required />
        </label>
        <button type="submit" disabled={busy} className="w-full rounded-full bg-tart-red py-3.5 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          {busy ? "…" : "تغییر رمز و ورود"}
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void login();
      }}
      className="w-full space-y-4 rounded-3xl border border-tart-charcoal/8 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
    >
      {status && (
        <p role="status" className="rounded-xl bg-tart-red/8 px-4 py-3 text-right text-sm text-tart-red-dark">
          {status.text}
        </p>
      )}
      <label className="block">
        <span className={labelClass}>شمارهٔ موبایل</span>
        <input type="tel" inputMode="numeric" dir="ltr" placeholder="۰۹۱۲۳۴۵۶۷۸۹" value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} required />
      </label>
      <label className="block">
        <span className={labelClass}>رمز عبور</span>
        <input type="password" dir="ltr" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} required />
      </label>
      <button type="submit" disabled={busy} className="w-full rounded-full bg-tart-red py-3.5 font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
        {busy ? "…" : "ورود به پنل"}
      </button>
      <Link href="/admin/forgot-password" className="block text-center text-xs font-bold text-tart-red-dark">
        رمز عبور را فراموش کرده‌اید؟ بازیابی با کد پیامکی
      </Link>
      <p className="rounded-xl bg-tart-charcoal/4 p-3 text-right text-[11px] leading-6 text-tart-muted">
        امنیت: بعد از ۵ تلاش ناموفق، حساب ۱۵ دقیقه قفل می‌شود. تمام اقدامات در پنل ثبت و قابل پیگیری است.
      </p>
    </form>
  );
}
