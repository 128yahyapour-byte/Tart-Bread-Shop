"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import type { AdminNavItem } from "@/components/admin/AdminNav";

type QuickItem = {
  key: string;
  label: string;
  subtitle?: string;
  href: string;
  icon?: string;
};

const groupTitles: Record<string, string> = {
  orders: "سفارش‌ها",
  customers: "مشتریان",
  products: "محصولات"
};

/**
 * جست‌وجوی فرمان پنل (⌘K / Ctrl+K): جست‌وجوی زندهٔ سفارش‌ها، مشتریان و
 * محصولات از سرور با همان مجوزهای هر بخش (حداکثر ۵ نتیجه از هر گروه)، همراه
 * پرش به بخش‌های پنل. حرکت با کلیدهای جهت، باز کردن با Enter و بستن با Esc؛
 * پس از بستن، تمرکز به عنصر قبلی برمی‌گردد.
 */
export default function AdminQuickSearch({ items }: { items: AdminNavItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [serverGroups, setServerGroups] = useState<Record<string, QuickItem[]>>({ orders: [], customers: [], products: [] });
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (!open && document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        event.preventDefault();
        if (open) {
          close();
        } else {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setOpen(true);
        }
        return;
      }
      if (open && event.key === "Escape") {
        event.preventDefault();
        close();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setServerGroups({ orders: [], customers: [], products: [] });
      setError("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const needle = query.trim().toLowerCase();

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setServerGroups({ orders: [], customers: [], products: [] });
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/admin/quick-search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        const result = await response.json();
        if (cancelled) return;
        if (!response.ok || !result.ok) {
          setError(result.message ?? "جست‌وجو انجام نشد.");
          setServerGroups({ orders: [], customers: [], products: [] });
        } else {
          setError("");
          setServerGroups({
            orders: (result.groups?.orders ?? []).map((item: any) => ({
              key: `order-${item.id}`,
              label: item.title,
              subtitle: item.subtitle,
              href: item.href
            })),
            customers: (result.groups?.customers ?? []).map((item: any) => ({
              key: `customer-${item.id}`,
              label: item.title,
              subtitle: item.subtitle,
              href: item.href
            })),
            products: (result.groups?.products ?? []).map((item: any) => ({
              key: `product-${item.id}`,
              label: item.title,
              subtitle: item.subtitle,
              href: item.href
            }))
          });
        }
      } catch {
        if (!cancelled) setError("ارتباط با سرور برقرار نشد.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const matchedSections: QuickItem[] = useMemo(() => {
    const list = needle
      ? items.filter((item) => item.label.toLowerCase().includes(needle))
      : items.slice(0, 8);
    return list.slice(0, 8).map((item) => ({
      key: `nav-${item.href}`,
      label: item.label,
      href: item.href,
      icon: item.icon
    }));
  }, [items, needle]);

  const groups = useMemo(() => {
    const result: { key: string; title: string; items: QuickItem[] }[] = [];
    for (const key of ["orders", "customers", "products"]) {
      const groupItems = serverGroups[key] ?? [];
      if (groupItems.length > 0) result.push({ key, title: groupTitles[key], items: groupItems });
    }
    if (matchedSections.length > 0) {
      result.push({ key: "sections", title: needle ? "بخش‌های هم‌نام" : "پرش سریع به بخش", items: matchedSections });
    }
    return result;
  }, [serverGroups, matchedSections, needle]);

  const flatItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const searchLinks: QuickItem[] = needle
    ? [
        { key: `all-orders-${needle}`, label: `همهٔ سفارش‌ها با «${query.trim()}»`, href: `/admin/orders?q=${encodeURIComponent(query.trim())}` },
        { key: `all-customers-${needle}`, label: `همهٔ مشتریان با «${query.trim()}»`, href: `/admin/customers?q=${encodeURIComponent(query.trim())}` },
        { key: `all-products-${needle}`, label: `همهٔ محصولات با «${query.trim()}»`, href: `/admin/products?q=${encodeURIComponent(query.trim())}` }
      ]
    : [];
  const allSelectable = useMemo(() => [...flatItems, ...searchLinks], [flatItems, searchLinks]);

  useEffect(() => {
    setActiveIndex(0);
  }, [groups.length, needle]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-quick-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function close() {
    setOpen(false);
    const target = previousFocus.current;
    previousFocus.current = null;
    setTimeout(() => target?.focus?.(), 0);
  }

  function go(href: string) {
    close();
    router.push(href);
  }

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (allSelectable.length ? (index + 1) % allSelectable.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (allSelectable.length ? (index - 1 + allSelectable.length) % allSelectable.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = allSelectable[activeIndex];
      if (item) go(item.href);
    }
  }

  let runningIndex = -1;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label="جست‌وجوی سریع پنل"
        title="جست‌وجوی سریع (⌘K)"
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40 sm:px-4"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px] sm:hidden">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-3.4-3.4" />
        </svg>
        <span className="hidden sm:inline">جست‌وجوی سریع</span>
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
          <div className="mx-auto flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white shadow-[0_16px_48px_rgba(26,26,26,.2)]">
            <div className="border-b border-tart-charcoal/6 p-3">
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="جست‌وجوی بخش، سفارش، مشتری یا محصول…"
                className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm"
                aria-label="جست‌وجو در پنل"
                role="combobox"
                aria-expanded="true"
                aria-controls="admin-quick-results"
                aria-activedescendant={allSelectable[activeIndex] ? `quick-${allSelectable[activeIndex].key}` : undefined}
                autoComplete="off"
              />
            </div>
            <div ref={listRef} id="admin-quick-results" role="listbox" className="flex-1 overflow-y-auto overscroll-contain p-3">
              {loading && (
                <p className="px-2 pb-2 text-[11px] text-tart-muted">در حال جست‌وجو…</p>
              )}
              {error && (
                <p role="alert" className="mb-2 rounded-xl bg-tart-red/8 px-3 py-2 text-xs font-bold text-tart-red-dark">{error}</p>
              )}
              {!loading && needle.length >= 2 && flatItems.length === 0 && !error && (
                <p className="px-2 py-3 text-xs text-tart-muted">نتیجه‌ای در سفارش‌ها، مشتریان و محصولات پیدا نشد.</p>
              )}
              {groups.map((group) => (
                <div key={group.key} className="mb-2">
                  <p className="px-1 pb-1 text-[10px] font-bold text-tart-muted">{group.title}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      runningIndex += 1;
                      const index = runningIndex;
                      const active = index === activeIndex;
                      return (
                        <button
                          key={item.key}
                          id={`quick-${item.key}`}
                          data-quick-index={index}
                          role="option"
                          aria-selected={active}
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => go(item.href)}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-right transition ${
                            active ? "bg-tart-red/8" : "hover:bg-tart-cream"
                          }`}
                        >
                          {item.icon && <span aria-hidden="true" className="w-4 text-center text-tart-muted">{item.icon}</span>}
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-xs font-bold ${active ? "text-tart-red-dark" : "text-tart-charcoal"}`}>{item.label}</span>
                            {item.subtitle && <span className="block truncate text-[10px] text-tart-muted">{item.subtitle}</span>}
                          </span>
                          <span aria-hidden="true" className="text-tart-muted">←</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {searchLinks.length > 0 && (
                <div className="mb-2 border-t border-tart-charcoal/6 pt-2">
                  <p className="px-1 pb-1 text-[10px] font-bold text-tart-muted">جست‌وجوی کامل</p>
                  <div className="space-y-1">
                    {searchLinks.map((link) => {
                      runningIndex += 1;
                      const index = runningIndex;
                      const active = index === activeIndex;
                      return (
                        <button
                          key={link.key}
                          id={`quick-${link.key}`}
                          data-quick-index={index}
                          role="option"
                          aria-selected={active}
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => go(link.href)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right text-xs font-bold transition ${
                            active ? "bg-tart-red/8 text-tart-red-dark" : "text-tart-charcoal hover:bg-tart-cream"
                          }`}
                        >
                          {link.label}
                          <span aria-hidden="true" className="text-tart-muted">←</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {!needle && (
                <p className="mt-1 rounded-xl bg-tart-cream px-3 py-2 text-[10px] leading-5 text-tart-muted">
                  هر چه بنویسی در سفارش‌ها، مشتریان و محصولات جست‌وجو می‌شود؛ با ↑↓ انتخاب و با Enter باز کن.
                </p>
              )}
            </div>
            <div className="border-t border-tart-charcoal/6 px-3 py-2 text-[10px] leading-5 text-tart-muted">
              میان‌برها: ⌘K یا Ctrl+K باز و بستهٔ همین کادر · Esc بستن ·{" "}
              <button
                type="button"
                onClick={() => {
                  close();
                  window.dispatchEvent(new Event("tart-admin-shortcuts-open"));
                }}
                className="font-bold text-tart-red underline underline-offset-2"
              >
                فهرست میان‌برها (?)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
