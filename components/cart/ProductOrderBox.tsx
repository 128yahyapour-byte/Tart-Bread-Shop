"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { flyToCart } from "@/components/cart/flyToCart";
import { formatToman } from "@/lib/money";

/** جعبهٔ سفارش در صفحهٔ محصول: تعداد، موجودی زنده و افزودن به سبد */
export default function ProductOrderBox({
  productId,
  slug,
  name,
  price,
  image,
  minQty,
  maxQty,
  remaining
}: {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image?: string | null;
  minQty: number;
  maxQty: number;
  remaining: number;
}) {
  const { add } = useCart();
  const limit = remaining < 0 ? maxQty : Math.max(0, Math.min(maxQty, remaining));
  const [qty, setQty] = useState(Math.min(minQty, Math.max(1, limit)));
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const hasPrice = price > 0;
  const canOrder = remaining !== 0 && limit >= minQty;

  if (!hasPrice) {
    return (
      <div className="rounded-2xl border border-tart-line bg-tart-surface p-5">
        <p className="text-sm leading-7 text-tart-muted">
          قیمت این محصول بر اساس نرخ روز اعلام می‌شود؛ برای سفارش با مجتمع تماس بگیرید.
        </p>
        <a href="tel:+985155253510" className="mt-3 flex min-h-12 items-center justify-center rounded-control bg-tart-accent px-4 text-center text-sm font-semibold text-white transition-colors hover:bg-tart-accent-strong">
          تماس: ۰۵۱-۵۵۲۵۳۵۱۰
        </a>
      </div>
    );
  }

  return (
    <div className="relative space-y-4 overflow-hidden rounded-[26px] border border-white/70 bg-[linear-gradient(180deg,#ffffff_0%,#fffbf4_100%)] p-5 shadow-[0_24px_50px_-28px_rgba(74,47,24,.65)]">
      <span aria-hidden="true" className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(200,138,59,.24),transparent_68%)]" />
      <div className="relative flex items-end justify-between gap-3 text-sm">
        <span className="flex flex-col">
          <span className="text-[11px] font-bold text-tart-muted">قیمت هر بسته</span>
          <strong className="font-nums text-[clamp(1.5rem,5vw,1.9rem)] font-extrabold leading-tight tracking-[-0.02em] text-tart-accent-strong">{formatToman(price)}</strong>
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-nums text-[11px] font-bold ${remaining >= 0 && remaining <= 5 ? "bg-tart-gold/15 text-tart-brown" : "bg-tart-green/10 text-tart-green"}`}>
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
          {remaining === 0 ? "ناموجود امروز" : remaining < 0 ? "موجود" : `${remaining.toLocaleString("fa-IR")} عدد برای امروز`}
        </span>
      </div>

      {canOrder ? (
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-tart-ink-soft">تعداد</span>
          <div className="flex items-center gap-1 rounded-full border border-tart-line bg-tart-surface p-1 shadow-[inset_0_1px_0_rgba(255,255,255,.9)]">
            <button type="button" onClick={() => setQty((value) => Math.max(minQty, value - 1))} className="grid h-11 w-11 place-items-center rounded-full text-lg font-bold text-tart-charcoal transition hover:bg-tart-red/10 hover:text-tart-red-dark" aria-label="کم کردن">−</button>
            <span className="w-10 text-center font-nums text-base font-bold">{qty.toLocaleString("fa-IR")}</span>
            <button type="button" onClick={() => setQty((value) => Math.min(limit, value + 1))} className="grid h-11 w-11 place-items-center rounded-full text-lg font-bold text-tart-charcoal transition hover:bg-tart-red/10 hover:text-tart-red-dark" aria-label="زیاد کردن">+</button>
          </div>
          <span className="text-xs text-tart-muted">حداکثر {limit.toLocaleString("fa-IR")} عدد</span>
        </div>
      ) : (
        <p className="relative rounded-2xl bg-tart-accent-soft px-3 py-2 text-xs leading-6 text-tart-accent-strong">
          {remaining === 0 ? "این محصول امروز موجود نیست" : `حداقل سفارش ${minQty.toLocaleString("fa-IR")} عدد است و موجودی امروز کافی نیست`}
        </p>
      )}

      {status && (
        <p role="status" className={`tart-fade-in relative rounded-2xl px-3 py-2 text-xs font-semibold ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
          {status.type === "ok" && (
            <Link href="/cart" className="mr-2 inline-flex items-center font-bold underline underline-offset-4">مشاهدهٔ سبد</Link>
          )}
        </p>
      )}

      <button
        type="button"
        disabled={!canOrder}
        onClick={() => {
          const source = document.querySelector<HTMLElement>("[data-product-gallery] img");
          flyToCart(source, image ?? null);
          add({ productId, slug, name, price, maxQty: limit, image }, qty);
          setStatus({ type: "ok", text: "به سبد اضافه شد" });
          window.setTimeout(() => setStatus(null), 2500);
        }}
        className="motion-press relative flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(165deg,#d92626_0%,#c91f1f_58%,#941515_100%)] px-4 text-[15px] font-extrabold text-white shadow-[0_18px_34px_-14px_rgba(201,31,31,.85)] transition-all duration-200 hover:brightness-110 active:scale-[.98] disabled:opacity-50"
      >
        {canOrder && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
        {!canOrder ? "سفارش آنلاین ممکن نیست" : "افزودن به سبد خرید"}
      </button>

      <p className="relative flex items-center justify-center gap-2 text-[11px] leading-6 text-tart-muted">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5 text-tart-green">
          <path d="M12 3l7 2.6v5.5c0 4.4-2.9 7.6-7 9.4-4.1-1.8-7-5-7-9.4V5.6L12 3Z" />
          <path d="m9 12 2.2 2.2L15 10" />
        </svg>
        پخت تازهٔ امروز · تحویل حضوری از مجتمع یا پیک کاشمر
      </p>
    </div>
  );
}
