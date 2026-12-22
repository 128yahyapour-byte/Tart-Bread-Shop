"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  categorySlug: string | null;
  price: number;
  availableToday: boolean;
  image: string | null;
  imageAlt: string | null;
}

/** نان‌های تازه‌تر: نام شامل عبارت یا دسته‌بندی آن را دارد */
function matches(product: CatalogProduct, query: string): boolean {
  if (!query) return true;
  return (
    product.name.includes(query) ||
    (product.category ?? "").includes(query) ||
    (product.categorySlug ?? "").includes(query)
  );
}

function BreadMark({ product }: { product: CatalogProduct }) {
  if (product.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={product.image} alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-10 w-10 flex-none rounded-full border border-tart-charcoal/10 bg-white object-cover" />
    );
  }
  return (
    <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-full border border-tart-charcoal/10 bg-tart-cream">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-tart-brown">
        <path d="M6 11c0-4 2.7-6 6-6s6 2 6 6c0 2-.8 3-1.5 3.5V19a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-4.5C6.8 14 6 13 6 11Z" />
        <path d="M9.5 10v2M12 9.5V12M14.5 10v2" />
      </svg>
    </span>
  );
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-3" aria-hidden="true">
      <span className="shimmer h-10 w-10 rounded-full bg-tart-charcoal/8" />
      <span className="shimmer h-4 w-40 rounded-full bg-tart-charcoal/8" />
    </div>
  );
}

/**
 * جست‌وجوی سربرگ: روی دکمهٔ ذره‌بین در هدر باز می‌شود، یک‌بار فهرست نان‌ها را
 * می‌گیرد و همان‌جا بر اساس نام و دسته فیلتر می‌کند. بستن با Escape، دکمه یا
 * کلیک بیرون؛ فوکوس به دکمهٔ آغازگر برمی‌گردد و داخل لایه حبس می‌ماند.
 */
export default function StoreSearch() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [query, setQuery] = useState("");
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const loadedRef = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    openerRef.current?.focus();
  }, []);

  const openOverlay = useCallback(() => {
    setOpen(true);
    if (!loadedRef.current) {
      loadedRef.current = true;
      setLoading(true);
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

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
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
  }, [open, close]);

  const normalizedQuery = query.trim();
  const results = products.filter((product) => matches(product, normalizedQuery));

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={openOverlay}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-full border border-tart-charcoal/10 bg-white text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
      >
        <span className="sr-only">جست‌وجوی نان‌ها</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-3.4-3.4" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="جست‌وجوی نان‌ها">
          <button
            type="button"
            onClick={close}
            aria-label="بستن جست‌وجو"
            className="absolute inset-0 h-full w-full cursor-default bg-tart-charcoal/50 backdrop-blur-sm"
          />
          <div
            ref={sheetRef}
            className="absolute inset-x-0 inset-y-0 mx-auto flex max-w-3xl flex-col bg-tart-cream shadow-[0_24px_80px_rgba(26,26,26,.28)] motion-reduce:transition-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-tart-charcoal/8 px-5 pb-4 pt-5">
              <div className="relative w-full">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-tart-muted">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m20 20-3.4-3.4" />
                </svg>
                <input
                  ref={inputRef}
                  type="search"
                  inputMode="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="جست‌وجوی نان یا دسته… مثل تنوری"
                  aria-label="جست‌وجوی نان‌ها"
                  className="w-full rounded-full border border-tart-charcoal/10 bg-white py-3.5 pr-12 pl-5 text-base font-semibold text-tart-charcoal outline-none placeholder:text-sm placeholder:font-normal placeholder:text-tart-muted focus:border-tart-red/50 focus:ring-2 focus:ring-tart-red/20"
                />
              </div>
              <button
                type="button"
                onClick={close}
                className="mt-1 grid h-10 w-10 flex-none place-items-center rounded-full border border-tart-charcoal/10 bg-white text-lg font-bold text-tart-muted transition hover:border-tart-red/40 hover:text-tart-red"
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
                <div className="rounded-2xl bg-white p-6 text-center text-sm leading-7 text-tart-muted" role="alert">
                  خواندن نان‌ها انجام نشد؛ اتصال را بررسی و دوباره تلاش کنید.
                </div>
              )}

              {!loading && !loadError && results.length === 0 && (
                <div className="rounded-2xl bg-white p-8 text-center">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto h-10 w-10 text-tart-brown/50">
                    <circle cx="11" cy="11" r="6.5" />
                    <path d="m20 20-3.4-3.4" />
                    <path d="M8.5 11h5" />
                  </svg>
                  <p className="mt-3 text-sm leading-7 text-tart-muted">
                    نانی با این نام یا دسته پیدا نشد. عبارت کوتاه‌تری بنویسید یا فهرست کامل نان‌ها را ببینید.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40"
                    >
                      پاک کردن
                    </button>
                    <button
                      type="button"
                      onClick={close}
                      className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40"
                    >
                      بستن
                    </button>
                  </div>
                </div>
              )}

              {!loading && !loadError && results.length > 0 && (
                <ul className="space-y-2">
                  {results.map((product) => (
                    <li key={product.id}>
                      <Link
                        href={`/products/${product.slug}`}
                        onClick={close}
                        className="flex min-h-14 items-center gap-3 rounded-2xl bg-white px-3 py-2.5 transition hover:bg-tart-cream"
                      >
                        <BreadMark product={product} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-extrabold text-tart-charcoal">{product.name}</span>
                          {product.category && (
                            <span className="mt-1 inline-flex rounded-full bg-tart-red/8 px-2.5 py-0.5 text-[11px] font-bold text-tart-red-dark">
                              {product.category}
                            </span>
                          )}
                        </span>
                        <span
                          className={`flex-none rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            product.availableToday ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"
                          }`}
                        >
                          {product.availableToday ? "موجود امروز" : "امروز پخت نمی‌شود"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
