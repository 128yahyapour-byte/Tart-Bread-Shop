"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { faNumber } from "@/lib/money";

/**
 * نشانگر زنگ هشدارهای امروز در سربرگ پنل: شمار هشدارهای باز مرکز هشدارها با
 * چیپ سرخ روی یک دکمهٔ زنگ که به /admin/alerts می‌رود. شمارش با ورود به هر
 * صفحهٔ تازهٔ پنل و هر ۵ دقیقه تازه می‌شود؛ بدون هشدار زنگ خاکستری و بدون
 * عدد می‌ماند و با پاسخ ۴۰۳ (کسی که مجوز هشدارها را ندارد) کل نشان پنهان است.
 */
export default function AdminAlertsBell({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const [count, setCount] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const load = () => {
      fetch("/api/admin/alerts/count", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { ok: false }))
        .then((data) => {
          if (cancelled) return;
          if (data?.ok && typeof data.count === "number") {
            setCount(data.count);
            setHidden(false);
          } else {
            setHidden(true);
          }
        })
        .catch(() => {
          if (!cancelled) setHidden(true);
        });
    };

    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, pathname]);

  if (!enabled || hidden) return null;

  const alerting = count !== null && count > 0;

  return (
    <Link
      href="/admin/alerts"
      aria-label="هشدارهای امروز"
      title="هشدارهای امروز"
      className={`relative grid h-11 w-11 place-items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40 ${
        alerting
          ? "border-tart-red/30 bg-tart-red/8 text-tart-red"
          : "border-tart-charcoal/10 bg-white text-tart-muted hover:border-tart-red/40 hover:text-tart-red"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px]">
        <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      {alerting ? (
        <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-tart-red px-1 font-nums text-[10px] font-bold leading-none text-white">
          {faNumber(count ?? 0)}
        </span>
      ) : null}
    </Link>
  );
}
