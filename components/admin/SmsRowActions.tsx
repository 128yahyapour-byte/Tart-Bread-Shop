"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showAdminToast } from "@/components/admin/AdminToast";

/** دکمه‌های هر ردیف پیامک: استعلام رسیدن به گوشی و ارسال دوبارهٔ ناموفق‌ها */
export default function SmsRowActions({
  id,
  status,
  hasProviderRef,
  configured
}: {
  id: string;
  status: string;
  hasProviderRef: boolean;
  configured: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"delivery" | "resend" | null>(null);

  async function post(path: "delivery" | "resend") {
    setBusy(path);
    try {
      const response = await fetch(`/api/admin/sms/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? "انجام نشد.");
      if (result.ok) router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(null);
    }
  }

  const canResend = status !== "sent";
  const canCheckDelivery = status === "sent" && hasProviderRef;

  return (
    <div className="flex flex-col items-stretch gap-1.5">
      <div className="flex gap-1.5">
        {canCheckDelivery && (
          <button
            type="button"
            onClick={() => void post("delivery")}
            disabled={busy !== null}
            className="rounded-full border border-tart-charcoal/12 px-3 py-1.5 text-[10px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
          >
            {busy === "delivery" ? "استعلام…" : "استعلام تحویل"}
          </button>
        )}
        {canResend && (
          <button
            type="button"
            onClick={() => void post("resend")}
            disabled={busy !== null}
            title={configured ? "ارسال دوبارهٔ همین پیام" : "پیکربندی فراپیامک کامل نیست"}
            className="rounded-full bg-tart-red/8 px-3 py-1.5 text-[10px] font-bold text-tart-red-dark transition hover:bg-tart-red hover:text-white disabled:opacity-50"
          >
            {busy === "resend" ? "ارسال…" : "ارسال دوباره"}
          </button>
        )}
      </div>
    </div>
  );
}
