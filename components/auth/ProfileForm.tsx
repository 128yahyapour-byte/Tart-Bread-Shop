"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatToman, faNumber } from "@/lib/money";
import {
  REFERRAL_DISCOUNT_TOMAN,
  REFERRAL_REWARD_POINTS,
  REFERRAL_REWARD_TOMAN
} from "@/lib/referrals";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

interface Profile {
  full_name: string;
  email: string | null;
  birthday: string | null;
  gender: string | null;
  marketing_optin: boolean | null;
  has_password: boolean;
}

export default function ProfileForm({
  profile,
  referral
}: {
  profile: Profile;
  referral: { code: string; link: string };
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name);
  const [email, setEmail] = useState(profile.email ?? "");
  const [birthday, setBirthday] = useState(profile.birthday ?? "");
  const [gender, setGender] = useState(profile.gender ?? "");
  const [marketing, setMarketing] = useState(Boolean(profile.marketing_optin));
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [referralNotice, setReferralNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copyText(value: string, label: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setReferralNotice(`${label} کپی شد.`);
    } catch {
      setReferralNotice("کپی خودکار انجام نشد؛ متن را دستی انتخاب و کپی کنید.");
    }
  }

  async function shareReferral() {
    if (!referral.link) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "نان تارت کاشمر",
          text: "با کد معرف من در نان تارت ثبت‌نام کن و تخفیف اولین سفارش را بگیر.",
          url: referral.link
        });
        return;
      } catch {
        /* اگر کاربر اشتراک‌گذاری را بست، به کپی برمی‌گردیم */
      }
    }
    await copyText(referral.link, "پیوند معرفی");
  }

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

      <div className="rounded-2xl border border-tart-gold/35 bg-tart-gold/10 p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-tart-brown">معرفی دوستان</p>
            <h2 className="text-lg font-extrabold">کد معرف شخصی شما</h2>
          </div>
          <span className="rounded-full bg-white/80 px-3 py-1 text-[10px] font-bold text-tart-brown">تخفیف اولین سفارش دوست‌تان</span>
        </div>
        {referral.code ? (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <strong dir="ltr" className="rounded-xl border border-tart-gold/40 bg-white px-4 py-3 font-latin font-nums text-lg tracking-[0.18em] text-tart-charcoal">
                {referral.code}
              </strong>
              <button type="button" onClick={() => void copyText(referral.code, "کد معرف")} className="rounded-full border border-tart-red bg-white px-4 py-2.5 text-xs font-bold text-tart-red transition hover:bg-tart-red/8">
                کپی کد
              </button>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                dir="ltr"
                value={referral.link}
                aria-label="پیوند معرفی دوستان"
                className="min-w-0 flex-1 rounded-xl border border-tart-gold/40 bg-white px-3 py-2.5 text-left font-latin text-xs text-tart-charcoal"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => void copyText(referral.link, "پیوند معرفی")} className="rounded-full border border-tart-charcoal/15 bg-white px-4 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40">
                  کپی پیوند
                </button>
                <button type="button" onClick={() => void shareReferral()} className="rounded-full bg-tart-red px-4 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
                  اشتراک‌گذاری
                </button>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-tart-gold/50 bg-white/70 p-4 text-xs text-tart-brown">
            کد معرف هنوز آماده نشده است؛ صفحه را تازه کنید.
          </p>
        )}
        {referralNotice && (
          <p role="status" className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-xs font-bold text-tart-green">
            {referralNotice}
          </p>
        )}
        <p className="mt-3 text-xs leading-7 text-tart-brown">
          دوست‌تان با وارد کردن این کد در ثبت‌نام یا اولین تسویه، {formatToman(REFERRAL_DISCOUNT_TOMAN, false)} تومان تخفیف اولین سفارش می‌گیرد. پس از پرداخت آن سفارش، {faNumber(REFERRAL_REWARD_POINTS)} امتیاز ({formatToman(REFERRAL_REWARD_TOMAN, false)} تومان اعتبار کیف پول) به حساب شما اضافه می‌شود. این کد فقط برای مشتریان جدید و اولین سفارش کار می‌کند.
        </p>
      </div>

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
            <span className={labelClass}>تاریخ تولد (شمسی)</span>
            <JalaliDatePicker
              value={birthday}
              onChange={setBirthday}
              clearable
              placeholder="انتخاب تاریخ تولد…"
              className={`${inputClass} text-left`}
              ariaLabel="انتخاب تاریخ تولد"
            />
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
