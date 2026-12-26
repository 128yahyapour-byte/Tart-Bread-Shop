"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import HairlineFigure from "@/components/system/HairlineFigure";

interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  price: number;
  availableToday: boolean;
  image: string | null;
  imageAlt: string | null;
}

/** نان‌های تازه‌تر: نام شامل عبارت یا دسته‌بندی آن را دارد */
function matches(product: CatalogProduct, query: string): boolean {
  if (!query) return true;
  return product.name.includes(query) || (product.category ?? "").includes(query);
}

function BreadMark({ product }: { product: CatalogProduct }) {
  if (product.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={product.image} alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-10 w-10 flex-none rounded-control border border-tart-line bg-tart-surface object-cover" />
    );
  }
  return (
    <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-control border border-tart-line bg-tart-surface-sunken">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-tart-brown">
        <path d="M6 11c0-4 2.7-6 6-6s6 2 6 6c0 2-.8 3-1.5 3.5V19a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-4.5C6.8 14 6 13 6 11Z" />
        <path d="M9.5 10v2M12 9.5V12M14.5 10v2" />
      </svg>
    </span>
  );
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-tart-surface px-3 py-3" aria-hidden="true">
      <span className="h-10 w-10 rounded-control bg-tart-surface-sunken" />
      <span className="h-4 w-40 rounded-md bg-tart-surface-sunken" />
    </div>
  );
}

/**
 * جست‌وجوی فرمان فروشگاه (الهام‌گرفته از command-menu در 21st):
 * با ⌘K / Ctrl+K یا دکمهٔ ذره‌بین باز می‌شود، فهرست نان‌ها را یک‌بار می‌گیرد،
 * با نام و دسته فیلتر می‌کند و با کلیدهای بالا/پایین و Enter قابل استفاده است.
 * بستن با Escape، دکمه یا کلیک بیرون؛ فوکوس به دکمهٔ آغازگر برمی‌گردد و داخل لایه حبس می‌ماند.
 */
export default function StoreSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const loadedRef = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    openerRef.current?.focus();
  }, []);

  const openOverlay = useCallback(() => {
    setOpen(true);
    setQuery("");
    setActiveIndex(0);
    if (!loadedRef.current) {
      loadedRef.current = true;
      setLoading(true);
      setLoadError(false);
      fetch("/api/catalog", { headers: { "Cache-Control": "no-store" } })
        .then((response) => response.json())
        .then((payload) => {
          if (payload?.ok && Array.isArray(payload.products)) setProducts(payload.products);
          else setLoadError(true);
        })
        .catch(() => setLoadError(true))
        .finally(() => setLoading(false));
    }
  }, []);

  const normalizedQuery = query.trim();
  const results = useMemo(
    () => products.filter((product) => matches(product, normalizedQuery)),
    [products, normalizedQuery]
  );
  const visibleResults = normalizedQuery ? results : results.slice(0, 8);
  const active = visibleResults.length ? Math.min(activeIndex, visibleResults.length - 1) : -1;

  /* لایهٔ جست‌وجو به بدنهٔ صفحه پرتال می‌شود تا بلور هدر و لایه‌بندی آن کادر جست‌وجو را محدود نکند */
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else openOverlay();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [open, close, openOverlay]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "ArrowDown" && visibleResults.length) {
        event.preventDefault();
        setActiveIndex((index) => (Math.min(index, visibleResults.length - 1) + 1) % visibleResults.length);
        return;
      }
      if (event.key === "ArrowUp" && visibleResults.length) {
        event.preventDefault();
        setActiveIndex((index) => (Math.min(index, visibleResults.length - 1) - 1 + visibleResults.length) % visibleResults.length);
        return;
      }
      if (event.key === "Enter" && active >= 0 && visibleResults[active]) {
        event.preventDefault();
        const target = visibleResults[active];
        close();
        router.push(`/products/${target.slug}`);
        return;
      }
      if (event.key === "Tab" && sheetRef.current) {
        const focusable = sheetRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, visibleResults, active, router]);

  useEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(`store-search-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={openOverlay}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Meta+K Control+K"
        title="جست‌وجوی نان‌ها (⌘K)"
        className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-control border border-tart-line bg-tart-surface text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong"
      >
        <span className="sr-only">جست‌وجوی نان‌ها</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-3.4-3.4" />
        </svg>
      </button>

      {open &&
        mounted &&
        createPortal(
          <div className="store-portal fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="جست‌وجوی نان‌ها">
          <button
            type="button"
            onClick={close}
            aria-label="بستن جست‌وجو"
            className="tart-fade-in absolute inset-0 h-full w-full cursor-default bg-tart-charcoal/50 backdrop-blur-sm"
          />
          <div
            ref={sheetRef}
            className="tart-fade-in absolute inset-x-0 inset-y-0 mx-auto flex max-w-3xl flex-col bg-tart-cream shadow-card"
          >
            <div className="flex items-start justify-between gap-3 border-b border-tart-line px-5 pb-4 pt-5">
              <div className="relative w-full">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-tart-muted">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m20 20-3.4-3.4" />
                </svg>
                <input
                  ref={inputRef}
                  type="search"
                  inputMode="search"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="store-search-results"
                  aria-autocomplete="list"
                  aria-activedescendant={active >= 0 ? `store-search-option-${active}` : undefined}
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
                  placeholder="جست‌وجوی نان یا دسته؛ مثلاً تنوری"
                  aria-label="جست‌وجوی نان‌ها"
                  className="w-full rounded-control border border-tart-line-strong bg-tart-surface py-3.5 pr-12 pl-16 text-base font-medium text-tart-ink outline-none placeholder:text-sm placeholder:font-normal placeholder:text-tart-muted focus:border-tart-accent focus:ring-2 focus:ring-tart-accent/15"
                />
                <kbd className="pointer-events-none absolute left-4 top-1/2 hidden -translate-y-1/2 rounded-md border border-tart-line bg-tart-cream px-1.5 py-0.5 font-latin text-[11px] text-tart-muted sm:block">Esc</kbd>
              </div>
              <button
                type="button"
                onClick={close}
                className="mt-1 grid h-12 w-12 flex-none place-items-center rounded-control border border-tart-line bg-tart-surface text-lg font-medium text-tart-muted transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong"
              >
                <span aria-hidden="true">×</span>
                <span className="sr-only">بستن</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {loading && (
                <div className="space-y-2">
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </div>
              )}

              {!loading && loadError && (
                <div className="rounded-2xl border border-tart-line bg-tart-surface p-6 text-center text-sm leading-7 text-tart-muted" role="alert">
                  خواندن نان‌ها انجام نشد؛ اتصال را بررسی و دوباره تلاش کنید.
                </div>
              )}

              {!loading && !loadError && visibleResults.length === 0 && (
                <div className="rounded-panel border border-tart-line bg-tart-surface p-8 text-center">
                  <HairlineFigure figure="terrain" label="نتیجه‌ای پیدا نشد" intensity={0.6} style={{ maxWidth: 180 }} />
                  <p className="mt-3 text-sm leading-7 text-tart-muted">
                    نانی با این نام یا دسته پیدا نشد. عبارت کوتاه‌تری بنویسید یا فهرست کامل نان‌ها را ببینید.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setQuery(""); setActiveIndex(0); inputRef.current?.focus(); }}
                      className="min-h-12 rounded-control border border-tart-line bg-tart-cream px-4 text-sm font-medium text-tart-ink transition-colors hover:border-tart-accent/40"
                    >
                      پاک کردن
                    </button>
                    <button
                      type="button"
                      onClick={close}
                      className="min-h-12 rounded-control border border-tart-line bg-tart-surface px-4 text-sm font-medium text-tart-ink transition-colors hover:border-tart-accent/40"
                    >
                      بستن
                    </button>
                  </div>
                </div>
              )}

              {!loading && !loadError && visibleResults.length > 0 && (
                <>
                  <p className="mb-2 px-1 text-xs text-tart-muted" aria-live="polite">
                    {normalizedQuery ? `${visibleResults.length.toLocaleString("fa-IR")} نتیجه` : "نان‌های تارت"}
                  </p>
                  <ul id="store-search-results" role="listbox" aria-label="نتایج جست‌وجو" className="space-y-2">
                    {visibleResults.map((product, index) => (
                      <li
                        key={product.id}
                        id={`store-search-option-${index}`}
                        role="option"
                        aria-selected={index === active}
                        onMouseEnter={() => setActiveIndex(index)}
                      >
                        <Link
                          href={`/products/${product.slug}`}
                          onClick={close}
                          tabIndex={-1}
                          className={`flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors ${
                            index === active
                              ? "border-tart-accent/40 bg-tart-accent-soft"
                              : "border-transparent bg-tart-surface hover:bg-tart-cream"
                          }`}
                        >
                          <BreadMark product={product} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-tart-ink">{product.name}</span>
                            {product.category && (
                              <span className="mt-1 inline-flex rounded-md bg-tart-accent-soft px-2 py-0.5 text-xs font-medium text-tart-accent-strong">
                                {product.category}
                              </span>
                            )}
                          </span>
                          <span
                            className={`flex flex-none items-center gap-1.5 text-xs font-medium ${
                              product.availableToday ? "text-tart-green" : "text-tart-muted"
                            }`}
                          >
                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                            {product.availableToday ? "موجود امروز" : "امروز پخت نمی‌شود"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
