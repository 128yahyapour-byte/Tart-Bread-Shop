"use client";

import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { flyToCart, shakeCartDown } from "@/components/cart/flyToCart";

export default function AddToCartButton({
  productId,
  slug,
  name,
  price,
  minQty = 1,
  maxQty,
  image,
  remaining,
  hasPrice
}: {
  productId: string;
  slug: string;
  name: string;
  price: number;
  minQty?: number;
  maxQty: number;
  image?: string | null;
  remaining: number;
  hasPrice: boolean;
}) {
  const { add, update, remove, items } = useCart();
  const [added, setAdded] = useState(false);
  const minimum = Math.max(1, minQty);
  const maxAvailable = Math.max(1, Math.min(maxQty, remaining < 0 ? maxQty : remaining));
  const cannotOrder = remaining === 0 || (remaining > 0 && remaining < minimum);
  const existing = items.find((item) => item.productId === productId);

  if (!hasPrice) {
    return (
      <a href="tel:+985155253510" className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full border border-tart-line bg-tart-cream px-3 py-2.5 text-center text-xs font-semibold text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong">
        قیمت روز تماس
      </a>
    );
  }

  if (existing) {
    const stepperMax = remaining >= 0 ? Math.max(1, Math.min(existing.maxQty, remaining)) : existing.maxQty;
    const productImageSource = (button: HTMLButtonElement) =>
      button.closest("article, [data-product-card]")?.querySelector<HTMLElement>("img") ??
      document.querySelector<HTMLElement>("[data-product-gallery] img");
    return (
      <div className="mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-full border border-tart-line bg-tart-surface p-1 shadow-[inset_0_1px_0_rgba(255,255,255,.9)]">
        <button
          type="button"
          onClick={(event) => {
            if (existing.qty <= 1) remove(productId);
            else update(productId, existing.qty - 1);
            shakeCartDown();
          }}
          aria-label={existing.qty <= 1 ? "حذف از سبد" : "کم کردن"}
          className="grid h-12 w-12 flex-none place-items-center rounded-full bg-tart-cream text-lg font-bold text-tart-charcoal transition hover:bg-tart-red/10 hover:text-tart-red-dark"
        >
          −
        </button>
        <span className="flex-1 text-center font-nums text-base font-bold text-tart-charcoal" aria-live="polite">
          {existing.qty.toLocaleString("fa-IR")}
        </span>
        <button
          type="button"
          onClick={(event) => {
            const source = productImageSource(event.currentTarget);
            flyToCart(source, image ?? null);
            update(productId, existing.qty + 1);
          }}
          disabled={existing.qty >= stepperMax}
          aria-label="زیاد کردن"
          className="grid h-12 w-12 flex-none place-items-center rounded-full bg-tart-cream text-lg font-bold text-tart-charcoal transition hover:bg-tart-red/10 hover:text-tart-red-dark disabled:cursor-not-allowed disabled:opacity-35"
        >
          +
        </button>
      </div>
    );
  }

  if (cannotOrder) {
    return (
      <button type="button" disabled className="mt-3 min-h-12 w-full rounded-full bg-tart-charcoal/10 px-3 py-2.5 text-xs font-semibold text-tart-muted">
        {remaining > 0 ? "موجودی کمتر از حداقل سفارش" : "ناموجود امروز"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        const card = event.currentTarget.closest("article, [data-product-card]");
        const source = card?.querySelector<HTMLElement>("img") ?? document.querySelector<HTMLElement>("[data-product-gallery] img");
        flyToCart(source, image ?? null);
        add({ productId, slug, name, price, maxQty: maxAvailable, image }, minimum);
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1400);
      }}
      className={`motion-press mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition-all duration-200 active:scale-[.98] ${
        added
          ? "bg-tart-green text-white shadow-[0_14px_28px_-14px_rgba(45,122,66,.8)]"
          : "bg-tart-red text-white shadow-[0_14px_28px_-14px_rgba(201,31,31,.8)] hover:bg-tart-red-dark hover:shadow-[0_16px_32px_-12px_rgba(201,31,31,.85)]"
      }`}
    >
      {!added && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 flex-none">
          <path d="M12 5v14M5 12h14" />
        </svg>
      )}
      {added ? "به سبد اضافه شد" : minimum > 1 ? `افزودن ${minimum.toLocaleString("fa-IR")} عدد` : "افزودن به سبد"}
    </button>
  );
}
