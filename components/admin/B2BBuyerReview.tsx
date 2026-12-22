import { confirmAction } from "@/components/admin/AdminConfirm";

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function B2BBuyerReview({
  buyerId,
  businessName,
  licenseNumber,
  status
}: {
  buyerId: string;
  businessName: string;
  licenseNumber: string;
  status: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<"approve" | "reject" | null>(null);
  const [license, setLicense] = useState(licenseNumber);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(action: "approve" | "reject") {
    if (busy) return;
    setError("");
    if (action === "approve") {
      if (license.trim().length < 2) {
        setError("شمارهٔ مجوز بهداشتی خریدار عمده را بررسی و وارد کنید.");
        return;
      }
      if (!(await confirmAction(`حساب «${businessName}» با شمارهٔ مجوز «${license.trim()}» تأیید شود؟`))) return;
    } else if (!(await confirmAction(`حساب «${businessName}» رد شود؟`))) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/b2b/buyers/${buyerId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          licenseNumber: license.trim(),
          reason: action === "reject" ? reason.trim() : undefined
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setError(result?.message ?? "ثبت نتیجهٔ بررسی حساب خریدار عمده انجام نشد.");
        return;
      }
      setOpen(null);
      setReason("");
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {status !== "approved" && (
        <button
          type="button"
          onClick={() => {
            setOpen(open === "approve" ? null : "approve");
            setError("");
          }}
          className="rounded-full bg-tart-green px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-tart-green/90"
        >
          تأیید حساب
        </button>
      )}
      {status !== "rejected" && (
        <button
          type="button"
          onClick={() => {
            setOpen(open === "reject" ? null : "reject");
            setError("");
          }}
          className="rounded-full border border-tart-red/25 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8"
        >
          رد حساب
        </button>
      )}

      {open === "approve" && (
        <div className="mt-2 space-y-2 rounded-xl border border-tart-green/25 bg-tart-green/5 p-3">
          <label className="block text-[11px] font-bold">
            بررسی شمارهٔ مجوز بهداشتی
            <input
              value={license}
              onChange={(event) => setLicense(event.target.value)}
              maxLength={60}
              dir="ltr"
              className="mt-1 w-full rounded-lg border border-tart-charcoal/10 bg-white px-2.5 py-1.5 text-left font-nums text-xs"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit("approve")}
              className="rounded-full bg-tart-green px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
            >
              {busy ? "…" : "تأیید با این مجوز"}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(null)} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold">
              انصراف
            </button>
          </div>
        </div>
      )}

      {open === "reject" && (
        <div className="mt-2 space-y-2 rounded-xl border border-tart-red/20 bg-tart-red/5 p-3">
          <label className="block text-[11px] font-bold">
            دلیل رد حساب (اختیاری)
            <textarea
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              className="mt-1 w-full rounded-lg border border-tart-charcoal/10 bg-white px-2.5 py-1.5 text-xs"
              placeholder="مثلاً شمارهٔ مجوز بهداشتی ناخوانا بود"
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit("reject")}
              className="rounded-full bg-tart-red px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
            >
              {busy ? "…" : "ثبت رد حساب"}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(null)} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold">
              انصراف
            </button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-[10px] leading-5 text-tart-red-dark">{error}</p>}
    </div>
  );
}
