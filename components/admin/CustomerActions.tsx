"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CustomerActions({
  customerId,
  isBlocked,
  isVip,
  notes
}: {
  customerId: string;
  isBlocked: boolean;
  isVip: boolean;
  notes: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [internalNotes, setInternalNotes] = useState(notes ?? "");

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setStatus(null);
    const response = await fetch(`/api/admin/customers/${customerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  async function saveNotes() {
    await patch({ notes: internalNotes });
  }

  return (
    <div className="space-y-4">
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void patch({ is_blocked: !isBlocked })}
          disabled={busy}
          className={`rounded-full px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-60 ${isBlocked ? "bg-tart-green" : "bg-tart-red"}`}
        >
          {isBlocked ? "برداشتن مسدودی" : "مسدودکردن مشتری"}
        </button>
        <button
          type="button"
          onClick={() => void patch({ is_vip: !isVip })}
          disabled={busy}
          className="rounded-full border border-tart-gold bg-white px-5 py-2.5 text-xs font-bold text-tart-brown transition hover:bg-tart-gold/10 disabled:opacity-60"
        >
          {isVip ? "حذف وضعیت ویژه" : "مشتری ویژه کن"}
        </button>
      </div>
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-2 text-base font-extrabold">یادداشت داخلی</h2>
        <textarea
          rows={3}
          value={internalNotes}
          onChange={(event) => setInternalNotes(event.target.value)}
          className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
          placeholder="یادداشت فقط برای تیم؛ مشتری نمی‌بیند."
        />
        <button type="button" onClick={() => void saveNotes()} disabled={busy} className="mt-2 rounded-full border border-tart-charcoal/10 px-5 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-60">
          ذخیرهٔ یادداشت
        </button>
      </div>
    </div>
  );
}
