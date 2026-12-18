"use client";

import Link from "next/link";
import { useState } from "react";

export default function NotifyMeButton({
  productId,
  isSignedIn,
  initialWaiting,
  returnTo,
  className = ""
}: {
  productId: string;
  isSignedIn: boolean;
  initialWaiting: boolean;
  returnTo: string;
  className?: string;
}) {
  const [waiting, setWaiting] = useState(initialWaiting);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function requestWait() {
    if (busy || waiting) return;
    setNotice(null);
    if (!isSignedIn) {
      setNotice({ type: "err", text: "برای «خبرم کن» اول وارد حساب خود شوید." });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/waitlist`, {
        method: "POST"
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setNotice({ type: "err", text: result?.message ?? "ثبت «خبرم کن» انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setWaiting(true);
      setNotice({ type: "ok", text: result.message ?? "به شما خبر می‌دهیم؛ وقتی نان موجود شد اطلاع می‌دهیم." });
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        aria-pressed={waiting}
        disabled={busy || waiting}
        onClick={() => void requestWait()}
        className={`w-full rounded-xl border py-2.5 text-xs font-bold transition disabled:cursor-default ${
          waiting
            ? "border-tart-green/30 bg-tart-green/10 text-tart-green disabled:opacity-100"
            : "border-tart-charcoal/10 bg-tart-cream text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red disabled:opacity-60"
        }`}
      >
        {waiting ? "به شما خبر می‌دهیم" : busy ? "در حال ثبت…" : "خبرم کن"}
      </button>
      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={`mt-2 rounded-xl px-3 py-2 text-[10px] leading-5 ${
            notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"
          }`}
        >
          {notice.text}
          {notice.type === "err" && !isSignedIn && (
            <>
              {" "}
              <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className="font-bold text-tart-red-dark underline">
                ورود
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
