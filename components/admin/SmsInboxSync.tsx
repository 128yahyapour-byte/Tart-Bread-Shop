"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** دکمهٔ همگام‌سازی دستی صندوق پیامک‌های دریافتی و اعمال «۱۱» و «۱۲» */
export default function SmsInboxSync() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function sync() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/sms/inbox", { method: "POST" });
      const data = await response.json();
      setMessage({ ok: Boolean(data.ok), text: data.message ?? "همگام‌سازی انجام نشد." });
      if (data.ok) router.refresh();
    } catch {
      setMessage({ ok: false, text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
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
      {message && (
        <p role="status" className={`max-w-72 rounded-lg px-2 py-1 text-[10px] leading-5 ${message.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
