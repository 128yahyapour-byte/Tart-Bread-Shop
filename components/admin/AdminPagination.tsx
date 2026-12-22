"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * صفحه‌بندی مشترک پنل: با router.push بدون ریلود کامل جابه‌جا می‌شود و پس از
 * هر تغییر صفحه، اسکرول نرم به سربرگ جدول (anchorId) برمی‌گردد. شمار «X مورد ·
 * صفحهٔ Y از Z» را هم پایین فهرست نشان می‌دهد تا کاربر بداند کجاست.
 * برای فهرست‌های سمت مرورگر (مثل کدهای تخفیف) به‌جای buildUrl از onPageChange
 * استفاده می‌شود.
 */
export default function AdminPagination({
  page,
  pages,
  total,
  unit,
  anchorId,
  buildUrl,
  onPageChange,
  label = "صفحه"
}: {
  page: number;
  pages: number;
  total?: number;
  unit?: string;
  anchorId?: string;
  buildUrl?: (over: Record<string, string>) => string;
  onPageChange?: (next: number) => void;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  function scrollToAnchor() {
    if (anchorId) document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function go(next: number) {
    if (next < 1 || next > pages || next === page) return;
    setBusy(true);
    scrollToAnchor();
    if (onPageChange) {
      onPageChange(next);
      setBusy(false);
      return;
    }
    if (buildUrl) router.push(buildUrl({ page: String(next) }));
  }

  return (
    <div className="scroll-mt-24 space-y-2 text-center text-xs font-bold">
      {total !== undefined && unit && (
        <p className="text-tart-muted">
          {total.toLocaleString("fa-IR")} {unit} · {label}ٔ {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}
        </p>
      )}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => go(page - 1)}
          disabled={page <= 1 || busy}
          className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
        >
          قبلی
        </button>
        {total === undefined && (
          <span className="text-tart-muted">{label}ٔ {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}</span>
        )}
        <button
          type="button"
          onClick={() => go(page + 1)}
          disabled={page >= pages || busy}
          className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
        >
          بعدی
        </button>
      </div>
    </div>
  );
}
