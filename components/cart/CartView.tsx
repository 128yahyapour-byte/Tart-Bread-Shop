"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { shakeCartDown } from "@/components/cart/flyToCart";
import RelatedBreads from "@/components/cart/RelatedBreads";
import HairlineFigure from "@/components/system/HairlineFigure";
import { formatToman } from "@/lib/money";
import type { CartQuotePayload } from "@/lib/cart-quote";
import { breadSrcSet } from "@/lib/images";

export default function CartView() {
  const { items, update, remove, clear, ready } = useCart();
  const [code, setCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  /* کد تخفیف یک آیتم جمع‌شده است؛ کادر درج فقط با کلیک مشتری باز می‌شود */
  const [discountOpen, setDiscountOpen] = useState(false);
  const [quote, setQuote] = useState<CartQuotePayload | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountAmount = quote?.promoDiscount ?? 0;
  const appliedDiscounts = quote?.discounts ?? [];
  const hasZeroPrice = items.some((item) => item.price === 0);
  const canQuote = items.length > 0 && !hasZeroPrice;
  /* کدی که واقعاً پذیرفته یا خودکار اعمال شده، همان در ردیف جمع‌شده نشان داده می‌شود */
  const acceptedCode = quote?.requestedApplied ? appliedCode : (quote?.discounts?.[0]?.code ?? "");
  const itemsKey = items.map((item) => `${item.productId}:${item.qty}`).join(",");
  const missingImageIds = items.filter((item) => !item.image).map((item) => item.productId).join(",");

  useEffect(() => {
    if (!ready || !missingImageIds) return;
    let active = true;
    fetch(`/api/products/thumbs?ids=${encodeURIComponent(missingImageIds)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (!active || !result?.ok) return;
        const next: Record<string, string | null> = {};
        for (const entry of result.items ?? []) next[entry.productId] = entry.image ?? null;
        setThumbs(next);
      })
      .catch(() => null);
    return () => { active = false; };
  }, [ready, missingImageIds]);

  useEffect(() => {
    if (!ready || !canQuote) {
      setQuote(null);
      setQuoteStatus("idle");
      setQuoteError(null);
      return;
    }
    const controller = new AbortController();
    setQuote(null);
    setQuoteStatus("loading");
    setQuoteError(null);
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: items.map((item) => ({ productId: item.productId, qty: item.qty })),
        discountCode: appliedCode,
        pointsToRedeem: 0
      })
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "محاسبهٔ تخفیف انجام نشد.");
        if (controller.signal.aborted) return;
        setQuote(result as CartQuotePayload);
        setQuoteStatus("ready");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          const raw = error instanceof Error ? error.message : "محاسبهٔ تخفیف انجام نشد.";
          /* پیام فنیِ قطع‌شدن پایگاه‌داده نباید به‌جای راهنمای کاربر نشان داده شود */
          const soft = /پایگاه‌داده|متصل نیست/.test(raw)
            ? appliedCode
              ? "فعلاً محاسبهٔ تخفیف در دسترس نیست؛ مبلغ نهایی در تسویه بررسی می‌شود."
              : null
            : raw;
          setQuoteError(soft);
          setQuoteStatus(soft ? "error" : "ready");
        }
      });
    return () => controller.abort();
    // سبد فقط با تغییر کلید اقلام (شناسه:تعداد) دوباره قیمت می‌گیرد، نه با هر تغییر هویت آیتم.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, canQuote, itemsKey, appliedCode]);

  function applyCode() {
    setDiscountOpen(true);
    setAppliedCode(code.trim());
  }

  if (!ready) {
    return <p className="tart-loading rounded-2xl bg-white p-10 text-center text-sm text-tart-muted">در حال بارگذاری سبد…</p>;
  }

  if (items.length === 0) {
    return (
      <div className="rounded-panel border border-tart-line bg-tart-surface p-8 text-center shadow-soft">
        <HairlineFigure figure="basket" label="سبد خرید خالی" intensity={0.6} />
        <h2 className="text-xl font-extrabold">سبدتان خالی است</h2>
        <p className="mt-2 text-sm text-tart-muted">از میان نان‌های تازهٔ تارت انتخاب کنید.</p>
        <Link href="/products" className="motion-press mt-5 inline-flex min-h-12 items-center rounded-control bg-tart-accent px-6 text-sm font-bold text-white transition-colors hover:bg-tart-accent-strong">
          دیدن نان‌ها
        </Link>
      </div>
    );
  }

  return (
    <>
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {hasZeroPrice && (
          <p className="rounded-2xl bg-tart-gold/10 p-3 text-xs leading-6 text-tart-brown">
            برخی اقلام «قیمت روز تماس» هستند و سفارش آنلاین نمی‌شوند؛ پیش از تسویه از سبد حذف‌شان کنید یا با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید.
          </p>
        )}
        {items.map((item) => {
          const itemImage = item.image ?? thumbs[item.productId] ?? null;
          const transitionStyle = { viewTransitionName: `cart-item-${item.productId}` } as CSSProperties;
          return (
            <div key={item.productId} className="tart-fade-in rounded-2xl border border-tart-line bg-tart-surface p-4 shadow-soft">
              <div className="flex items-start gap-3">
                <div className="h-16 w-16 flex-none overflow-hidden rounded-inner bg-tart-surface-sunken">
                  {itemImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img style={transitionStyle} src={itemImage} srcSet={breadSrcSet(itemImage)} sizes="64px" alt={item.name} className="h-full w-full object-contain p-1" loading="lazy" decoding="async" />
                  ) : (
                    <span style={transitionStyle} className="grid h-full w-full place-items-center font-latin text-[9px] text-tart-brown/60">TART</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/products/${item.slug}`} data-view-transition="product-cart" className="min-w-0 break-words text-sm font-semibold leading-6 hover:text-tart-red">{item.name}</Link>
                    <button type="button" onClick={() => remove(item.productId)} aria-label={`حذف ${item.name} از سبد`} className="inline-flex min-h-11 shrink-0 items-center rounded-control border border-tart-red/30 px-3 py-1.5 text-xs font-semibold text-tart-red transition-colors hover:bg-tart-red/8">
                      حذف
                    </button>
                  </div>
                  <p className="mt-1 font-nums text-xs leading-5 text-tart-muted">
                    {item.price > 0 ? `${formatToman(item.price, false)} × ${item.qty.toLocaleString("fa-IR")}` : "قیمت روز تماس"}
                  </p>
                  {item.remaining !== undefined && item.remaining >= 0 && (
                    <p className={`mt-1 text-[10px] font-bold ${item.remaining === 0 ? "text-tart-red-dark" : "text-tart-muted"}`}>
                      {item.remaining === 0 ? "ناموجود امروز" : `${item.remaining.toLocaleString("fa-IR")} عدد باقی‌مانده امروز`}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-tart-charcoal/5 pt-3">
                <div className="flex items-center gap-1 rounded-full border border-tart-charcoal/10 p-1">
                  <button type="button" onClick={() => { update(item.productId, item.qty - 1); shakeCartDown(); }} className="grid h-11 w-11 place-items-center rounded-full text-lg hover:bg-tart-cream" aria-label="کم کردن">−</button>
                  <span className="w-8 text-center font-nums text-sm font-bold">{item.qty.toLocaleString("fa-IR")}</span>
                  <button type="button" onClick={() => update(item.productId, item.qty + 1)} disabled={item.qty >= item.maxQty} className="grid h-11 w-11 place-items-center rounded-full text-lg hover:bg-tart-cream disabled:cursor-not-allowed disabled:opacity-35" aria-label="زیاد کردن">+</button>
                </div>
                <strong className="font-nums text-sm text-tart-red-dark">
                  {item.price > 0 ? formatToman(item.price * item.qty, false) : "—"}
                </strong>
              </div>
            </div>
          );
        })}
        <button type="button" onClick={() => clear()} className="inline-flex min-h-11 items-center rounded-control px-2 text-xs font-semibold text-tart-red-dark">
          خالی‌کردن سبد
        </button>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-tart-line bg-tart-surface p-4 shadow-soft">
          <button
            type="button"
            onClick={() => setDiscountOpen((open) => !open)}
            aria-expanded={discountOpen}
            aria-controls="cart-discount-panel"
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-1 text-right"
          >
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-tart-ink">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5 flex-none text-tart-accent">
                <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
                <circle cx="7.5" cy="7.5" r="1.2" />
              </svg>
              کد تخفیف
              {acceptedCode && <span className="truncate rounded-full bg-tart-green/10 px-2.5 py-0.5 font-latin text-[11px] font-bold text-tart-green">{acceptedCode}</span>}
            </span>
            <span className="flex-none text-xs font-bold text-tart-red-dark">
              {discountOpen ? "بستن" : acceptedCode ? "تغییر کد" : "دارم، وارد می‌کنم"}
            </span>
          </button>
          {discountOpen && (
            <div id="cart-discount-panel" className="mt-3 space-y-2">
              <div className="flex gap-2">
                <input
                  value={code}
                  onChange={(event) => { setCode(event.target.value); setAppliedCode(""); }}
                  placeholder="مثلاً WELCOME10"
                  dir="ltr"
                  autoFocus
                  className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm"
                />
                <button type="button" onClick={applyCode} disabled={!canQuote || quoteStatus === "loading"} className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
                  {quoteStatus === "loading" ? "بررسی…" : "اعمال"}
                </button>
              </div>
              {quote?.requestedMessage && (
                <p role={quote.requestedFailed ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-xs leading-6 ${quote.requestedFailed ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-gold/15 text-tart-brown"}`}>
                  {quote.requestedMessage}
                </p>
              )}
              {quote?.discountMessage && (
                <p role="status" className="rounded-xl bg-tart-green/10 px-3 py-2 text-xs leading-6 text-tart-green">
                  {quote.discountMessage}
                </p>
              )}
              {quoteError && (
                <p role="alert" className="rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">{quoteError}</p>
              )}
              {canQuote && quoteStatus === "loading" && (
                <p role="status" className="text-xs text-tart-muted">در حال بررسی تخفیف‌های قابل‌اعمال…</p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-tart-line bg-tart-surface p-5 shadow-soft">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><strong className="font-nums">{formatToman(subtotal, false)}</strong></div>
            {appliedDiscounts.length > 0 ? appliedDiscounts.map((entry) => (
              <div key={entry.id} className="flex justify-between text-tart-green">
                <span>تخفیف{entry.autoApplied ? " خودکار" : ""} ({entry.code})</span>
                <strong className="font-nums">− {formatToman(entry.amount, false)}</strong>
              </div>
            )) : discountAmount > 0 && (
              <div className="flex justify-between text-tart-green"><span>تخفیف</span><strong className="font-nums">− {formatToman(discountAmount, false)}</strong></div>
            )}
            <div className="flex justify-between"><span className="text-tart-muted">هزینهٔ ارسال</span><span className="text-xs">در تسویه محاسبه می‌شود</span></div>
            <div className="flex justify-between border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
              <span>مبلغ نهایی</span>
              <span className="font-nums text-tart-red">{formatToman(Math.max(0, subtotal - discountAmount), false)}</span>
            </div>
          </div>
          <Link
            href="/checkout"
            className="motion-press mt-4 flex min-h-12 items-center justify-center gap-2 rounded-control bg-tart-accent px-4 text-center font-bold text-white shadow-soft transition-colors hover:bg-tart-accent-strong"
          >
            ادامه به تسویه
            <span aria-hidden="true">←</span>
          </Link>
        </div>
      </aside>
    </div>
    <div className="tart-sticky-bar tart-sticky-up fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 rounded-full border border-white/70 bg-white/90 px-3 py-2.5 shadow-[0_20px_44px_-14px_rgba(23,19,16,.42),inset_0_1px_0_rgba(255,255,255,.9)] backdrop-blur-2xl backdrop-saturate-150 lg:hidden">
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] text-tart-muted">مبلغ نهایی</span>
        <strong className="block font-nums text-base text-tart-red-dark">
          {formatToman(Math.max(0, subtotal - discountAmount), false)} تومان
        </strong>
      </div>
      <Link
        href="/checkout"
        className="motion-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-control bg-tart-accent px-5 text-sm font-bold text-white shadow-soft transition-colors hover:bg-tart-accent-strong"
      >
        ادامه به تسویه
      </Link>
    </div>
    <RelatedBreads className="mt-10" />
    </>
  );
}
