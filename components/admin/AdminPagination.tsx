"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * صفحه‌بندی مشترک پنل: با router.push بدون ریلود کامل جابه‌جا می‌شود و پس از
 * هر تغییر صفحه، فوکوس/اسکرول به سربرگ جدول برمی‌گردد.
 */
export default function AdminPagination({
  page,
  pages,
  buildUrl,
  label = "صفحه"
}: {
  page: number;
  pages: number;
  buildUrl: (over: Record<string, string>) => string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (busy) {
      anchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [busy]);

  function go(next: number) {
    if (next < 1 || next > pages || next === page) return;
    setBusy(true);
    router.push(buildUrl({ page: String(next) }));
  }

  return (
    <div ref={anchorRef} className="flex scroll-mt-24 flex-wrap items-center justify-center gap-2 text-xs font-bold">
      <button
        type="button"
        onClick={() => go(page - 1)}
        disabled={page <= 1 || busy}
        className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
      >
        قبلی
      </button>
      <span className="text-tart-muted">{label}ٔ {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}</span>
      <button
        type="button"
        onClick={() => go(page + 1)}
        disabled={page >= pages || busy}
        className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
      >
        بعدی
      </button>
    </div>
  );
}
