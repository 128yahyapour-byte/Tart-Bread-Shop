"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showAdminToast } from "@/components/admin/AdminToast";
import { confirmAction } from "@/components/admin/AdminConfirm";

/** ارسال دوبارهٔ تازه‌ترین پیامک‌های ناموفق (به‌جز کد ورود) با یک دکمه */
export default function SmsFailedResendButton({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function resend() {
    if (busy) return;
    const approved = await confirmAction(`تازه‌ترین پیامک‌های ناموفق (حداکثر ۵ پیامک) دوباره ارسال شود؟`);
    if (!approved) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/sms/resend-failed", { method: "POST" });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? "ارسال دوباره انجام نشد.");
      if (result.ok) router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void resend()}
      disabled={busy}
      className="inline-flex min-h-10 items-center rounded-full border border-tart-red/30 bg-tart-red/8 px-4 py-2 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red hover:text-white disabled:opacity-50"
    >
      {busy ? "در حال ارسال…" : `ارسال دوبارهٔ ناموفق‌ها (${count.toLocaleString("fa-IR")})`}
    </button>
  );
}
