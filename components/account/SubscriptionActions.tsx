"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { subscriptionCadenceLabel, type SubscriptionCadence } from "@/lib/subscription-cadence";

type Action = "pause" | "resume" | "skip" | "unskip" | "cancel";

/** دکمه‌های مدیریت اشتراک: توقف، ادامه، رد کردن یک دوره و لغو اشتراک. */
export default function SubscriptionActions({
  subscriptionId,
  status,
  cadence,
  skipNextDateLabel
}: {
  subscriptionId: string;
  status: "active" | "paused";
  cadence: SubscriptionCadence;
  skipNextDateLabel: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const cadenceLabel = subscriptionCadenceLabel(cadence);
  const period = cadence === "monthly" ? "ماه" : "هفته";

  async function run(action: Action) {
    if (busy) return;
    if (
      action === "cancel" &&
      !window.confirm(`اشتراک ${cadenceLabel} نان لغو شود؟ پیش‌نویس تأییدنشده هم لغو می‌شود و برای ادامه باید اشتراک تازه بسازید.`)
    ) {
      return;
    }
    setBusy(action);
    setNotice(null);
    try {
      const response = await fetch(`/api/account/subscriptions/${encodeURIComponent(subscriptionId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "انجام این کار ممکن نشد.");
      setNotice({ type: "ok", text: result.message });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "انجام این کار ممکن نشد." });
    } finally {
      setBusy(null);
    }
  }

  const ghostClass = "min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50";
  const redClass = "min-h-10 rounded-full bg-tart-red px-5 py-2 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {status === "paused" ? (
          <button type="button" disabled={busy !== null} onClick={() => void run("resume")} className={ghostClass}>
            {busy === "resume" ? "در حال ادامه…" : "ادامه"}
          </button>
        ) : (
          <button type="button" disabled={busy !== null} onClick={() => void run("pause")} className={ghostClass}>
            {busy === "pause" ? "در حال توقف…" : "موقتاً متوقف کن"}
          </button>
        )}

        {skipNextDateLabel ? (
          <button type="button" disabled={busy !== null} onClick={() => void run("unskip")} className={ghostClass}>
            {busy === "unskip" ? "در حال لغو…" : `لغو رد کردن ${skipNextDateLabel}`}
          </button>
        ) : status === "active" ? (
          <button type="button" disabled={busy !== null} onClick={() => void run("skip")} className={ghostClass}>
            {busy === "skip" ? "در حال رد کردن…" : `رد کردن یک ${period}`}
          </button>
        ) : null}

        <button type="button" disabled={busy !== null} onClick={() => void run("cancel")} className={redClass}>
          {busy === "cancel" ? "در حال لغو اشتراک…" : "لغو اشتراک"}
        </button>
      </div>
      {notice && (
        <p role={notice.type === "err" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-xs leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
