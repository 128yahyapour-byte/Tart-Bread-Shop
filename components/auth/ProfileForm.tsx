"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Profile {
  full_name: string;
  email: string | null;
  birthday: string | null;
  gender: string | null;
  marketing_optin: boolean | null;
  has_password: boolean;
}

export default function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name);
  const [email, setEmail] = useState(profile.email ?? "");
  const [birthday, setBirthday] = useState(profile.birthday ?? "");
  const [gender, setGender] = useState(profile.gender ?? "");
  const [marketing, setMarketing] = useState(Boolean(profile.marketing_optin));
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile() {
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName, email, birthday, gender, marketing_optin: marketing })
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  async function savePassword() {
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setCurrentPassword("");
      setNewPassword("");
      router.refresh();
    }
  }

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

  return (
    <div className="space-y-6">
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void saveProfile();
        }}
        className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <h2 className="text-lg font-extrabold">اطلاعات شخصی</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>نام و نام خانوادگی</span>
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} required />
          </label>
          <label className="block">
            <span className={labelClass}>ایمیل (اختیاری)</span>
            <input type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className={`${inputClass} text-left`} />
          </label>
          <label className="block">
            <span className={labelClass}>تاریخ تولد (میلادی)</span>
            <input type="date" dir="ltr" value={birthday} onChange={(event) => setBirthday(event.target.value)} className={`${inputClass} text-left`} />
          </label>
          <label className="block">
            <span className={labelClass}>جنسیت (اختیاری)</span>
            <select value={gender} onChange={(event) => setGender(event.target.value)} className={inputClass}>
              <option value="">انتخاب نشده</option>
              <option value="female">زن</option>
              <option value="male">مرد</option>
              <option value="other">ترجیح می‌دهم نگویم</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={marketing} onChange={(event) => setMarketing(event.target.checked)} className="h-4 w-4" />
          مایل‌ام تخفیف‌ها و اخبار نان تارت را دریافت کنم
        </label>
        <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          {busy ? "…" : "ذخیرهٔ پروفایل"}
        </button>
      </form>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void savePassword();
        }}
        className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <h2 className="text-lg font-extrabold">{profile.has_password ? "تغییر رمز عبور" : "ساخت رمز عبور"}</h2>
        {profile.has_password && (
          <label className="block">
            <span className={labelClass}>رمز فعلی</span>
            <input type="password" dir="ltr" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={`${inputClass} text-left`} required />
          </label>
        )}
        <label className="block">
          <span className={labelClass}>رمز جدید (حداقل ۸ نویسه)</span>
          <input type="password" dir="ltr" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={`${inputClass} text-left`} required />
        </label>
        <button type="submit" disabled={busy} className="rounded-full border border-tart-red bg-white px-6 py-3 text-sm font-bold text-tart-red transition hover:bg-tart-red/8 disabled:opacity-60">
          {busy ? "…" : "ذخیرهٔ رمز"}
        </button>
      </form>
    </div>
  );
}
