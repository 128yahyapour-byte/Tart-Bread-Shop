"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** دکمهٔ کپی محصول با عکس‌ها و واریانت‌ها در صفحهٔ ویرایش */
export default function ProductCopyButton({
  productId,
  productName
}: {
  productId: string;
  productName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function copy() {
    if (busy) return;
    if (!(await confirmAction(`از محصول «${productName}» با عکس‌ها و واریانت‌هایش یک کپی ساخته شود؟`))) return;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}/copy`, {
        method: "POST"
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok || !result?.id) {
        setStatus({ type: "err", text: result?.message ?? "کپی محصول انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      router.push(`/admin/products/${result.id}`);
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button
        type="button"
        onClick={() => void copy()}
        disabled={busy}
        className="rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
      >
        {busy ? "در حال کپی…" : "کپی محصول"}
      </button>
      {status && (
        <p
          role={status.type === "err" ? "alert" : "status"}
          className={`rounded-xl px-3 py-1.5 text-[11px] ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {status.text}
        </p>
      )}
    </div>
  );
}
