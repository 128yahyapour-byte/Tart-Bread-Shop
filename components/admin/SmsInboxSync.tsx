"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showAdminToast } from "@/components/admin/AdminToast";

/** دکمهٔ همگام‌سازی دستی صندوق پیامک‌های دریافتی و اعمال «۱۱» و «۱۲» */
export default function SmsInboxSync() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function sync() {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/sms/inbox", { method: "POST" });
      const data = await response.json();
      showAdminToast(data.ok ? "ok" : "err", data.message ?? "همگام‌سازی انجام نشد.");
      if (data.ok) router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-1.5">
      <button
        type="button"
        onClick={() => void sync()}
        disabled={busy}
        className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-[11px] font-bold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "همگام‌سازی…" : "همگام‌سازی پیام‌های تازه"}
      </button>
    </div>
  );
}
