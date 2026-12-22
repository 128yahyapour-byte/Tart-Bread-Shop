"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RestoreProductButton({
  productId,
  productName
}: {
  productId: string;
  productName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function restore() {
    if (!(await confirmAction(`محصول «${productName}» دوباره فعال و به فروشگاه برگردد؟`))) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/products/${productId}/restore`, { method: "POST" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        showAdminToast("err", result?.message ?? "بازگردانی محصول ناموفق بود.");
        return;
      }
      router.refresh();
    } catch {
      showAdminToast("err", "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => void restore()}
        className="rounded-full bg-tart-green/10 px-3 py-1.5 text-[11px] font-bold text-tart-green transition hover:bg-tart-green/15 disabled:opacity-60"
      >
        {busy ? "…" : "بازگردانی"}
      </button>
    </span>
  );
}
