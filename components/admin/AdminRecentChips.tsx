"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * نوار «کارهای در حال بررسی» در سربرگ پنل: سفارش‌ها و مشتری‌هایی که در همین
 * نشست مرورگر باز شده‌اند (شناسه از نشانی‌های بازدیدشده، در sessionStorage؛
 * بدون جدول و بدون سرور). حداکثر ۵ چیپ، حذف با ×، و کلیک هر چیپ همان صفحه را
 * در تب تازه باز می‌کند؛ وقتی چیزی باز نشده باشد نوار پنهان می‌ماند.
 */

const STORAGE_KEY = "tart-admin-recent-pages";
const MAX_CHIPS = 5;

type RecentEntry = {
  href: string;
  kind: "order" | "customer";
  id: string;
};

const ORDER_PATTERN = /^\/admin\/orders\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const CUSTOMER_PATTERN = /^\/admin\/customers\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function readEntries(): RecentEntry[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is RecentEntry =>
        entry && typeof entry.href === "string" && (entry.kind === "order" || entry.kind === "customer") && typeof entry.id === "string"
    );
  } catch {
    return [];
  }
}

function saveEntries(entries: RecentEntry[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* حافظهٔ نشست در دسترس نیست؛ نوار فقط همین بار کار می‌کند */
  }
}

function identify(pathname: string): RecentEntry | null {
  const orderMatch = ORDER_PATTERN.exec(pathname);
  if (orderMatch) return { href: pathname, kind: "order", id: orderMatch[1].toLowerCase() };
  const customerMatch = CUSTOMER_PATTERN.exec(pathname);
  if (customerMatch) return { href: pathname, kind: "customer", id: customerMatch[1].toLowerCase() };
  return null;
}

export default function AdminRecentChips() {
  const pathname = usePathname();
  const [entries, setEntries] = useState<RecentEntry[]>([]);

  /* ثبت صفحهٔ باز‌شده از نشانی؛ هر بازدید همان صفحه را به صدر می‌برد */
  useEffect(() => {
    const identified = identify(pathname);
    if (!identified) return;
    const current = readEntries().filter((entry) => entry.href !== identified.href);
    const next = [identified, ...current].slice(0, MAX_CHIPS);
    saveEntries(next);
    setEntries(next);
  }, [pathname]);

  useEffect(() => {
    setEntries(readEntries());
  }, []);

  function remove(href: string) {
    const next = readEntries().filter((entry) => entry.href !== href);
    saveEntries(next);
    setEntries(next);
  }

  if (entries.length === 0) return null;

  return (
    <nav
      aria-label="صفحه‌های باز‌شدهٔ اخیر این نشست"
      className="flex flex-wrap items-center gap-1.5 border-b border-tart-charcoal/6 bg-tart-cream/90 px-4 py-2 backdrop-blur sm:px-5 lg:px-7"
      data-admin-chips
    >
      <span className="text-[10px] font-bold text-tart-muted">در حال بررسی:</span>
      {entries.map((entry) => (
        <div
          key={entry.href}
          className="flex items-center gap-0.5 rounded-full border border-tart-charcoal/10 bg-white pl-1.5 pr-1"
        >
          <a
            href={entry.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold text-tart-charcoal transition hover:text-tart-red-dark"
            title={entry.href}
          >
            <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${entry.kind === "order" ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-gold/15 text-tart-brown"}`}>
              {entry.kind === "order" ? "سفارش" : "مشتری"}
            </span>
            <span dir="ltr" className="font-latin font-mono text-[10px]">{entry.id.slice(0, 8)}</span>
          </a>
          <button
            type="button"
            onClick={() => remove(entry.href)}
            aria-label={`بستن چیپ ${entry.kind === "order" ? "سفارش" : "مشتری"} ${entry.id.slice(0, 8)}`}
            className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-tart-muted transition hover:bg-tart-red/8 hover:text-tart-red-dark"
          >
            ×
          </button>
        </div>
      ))}
    </nav>
  );
}
