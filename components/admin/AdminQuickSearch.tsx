"use client";


"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminNavItem } from "@/components/admin/AdminNav";

/**
 * جست‌وجوی سریع پنل (⌘K / Ctrl+K): پرش به هر بخش و جست‌وجوی سفارش، مشتری و
 * محصول با همان جست‌وجوی صفحه‌های موجود (بدون API تازه). میان‌برهای g+key:
 * g→d داشبورد، g→o سفارش‌ها، g→p تختهٔ پخت، g→a هشدارها، g→s گزارش‌ها.
 */
export default function AdminQuickSearch({ items }: { items: AdminNavItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingG = useRef(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (typing) return;
      if (open && event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key.toLowerCase() === "g" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        pendingG.current = true;
        setTimeout(() => {
          pendingG.current = false;
        }, 1200);
        return;
      }
      if (pendingG.current && !event.metaKey && !event.ctrlKey && !event.altKey) {
        pendingG.current = false;
        const map: Record<string, string> = {
          d: "/admin",
          o: "/admin/orders",
          p: "/admin/bake-board",
          a: "/admin/alerts",
          s: "/admin/reports"
        };
        const href = map[event.key.toLowerCase()];
        if (href) {
          event.preventDefault();
          router.push(href);
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, router]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const needle = query.trim().toLowerCase();
  const matchedSections = needle
    ? items.filter((item) => item.label.toLowerCase().includes(needle)).slice(0, 8)
    : items.slice(0, 10);
  const showSearchLinks = needle.length > 0;

  function close() {
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
        aria-haspopup="dialog"
      >
        جست‌وجوی سریع
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="جست‌وجوی سریع پنل"
          className="fixed inset-0 z-[65] bg-tart-charcoal/40 p-4 backdrop-blur-sm sm:p-8"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="mx-auto w-full max-w-lg rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_16px_48px_rgba(26,26,26,.2)]">
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جست‌وجوی بخش، سفارش، مشتری یا محصول…"
              className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm"
              aria-label="جست‌وجو در پنل"
            />
            {showSearchLinks && (
              <div className="mt-3">
                <p className="px-1 pb-1 text-[10px] font-bold text-tart-muted">جست‌وجو در بخش‌ها</p>
                <div className="space-y-1">
                  {[
                    { label: `سفارش‌ها با «${query.trim()}»`, href: `/admin/orders?q=${encodeURIComponent(query.trim())}` },
                    { label: `مشتریان با «${query.trim()}»`, href: `/admin/customers?q=${encodeURIComponent(query.trim())}` },
                    { label: `محصولات با «${query.trim()}»`, href: `/admin/products?q=${encodeURIComponent(query.trim())}` }
                  ].map((link) => (
                    <button
                      key={link.href}
                      type="button"
                      onClick={() => {
                        close();
                        router.push(link.href);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right text-xs font-bold text-tart-charcoal transition hover:bg-tart-cream"
                    >
                      {link.label}
                      <span aria-hidden="true" className="text-tart-muted">←</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3">
              <p className="px-1 pb-1 text-[10px] font-bold text-tart-muted">{needle ? "بخش‌های هم‌نام" : "پرش سریع به بخش"}</p>
              <div className="space-y-1">
                {matchedSections.length === 0 && !showSearchLinks && (
                  <p className="px-3 py-2 text-xs text-tart-muted">چیزی پیدا نشد.</p>
                )}
                {matchedSections.map((item) => (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      close();
                      router.push(item.href);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-right text-xs font-bold text-tart-charcoal transition hover:bg-tart-cream"
                  >
                    <span aria-hidden="true" className="w-4 text-center text-tart-muted">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-tart-cream px-3 py-2 text-[10px] leading-5 text-tart-muted">
              میان‌برها: ⌘K یا Ctrl+K باز و بستهٔ همین کادر · g سپس d داشبورد · g سپس o سفارش‌ها · g سپس p تختهٔ پخت · g سپس a هشدارها · g سپس s گزارش‌ها
            </p>
          </div>
        </div>
      )}
    </>
  );
}
