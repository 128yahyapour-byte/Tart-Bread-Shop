"use client";

import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";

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
      <a href="tel:+985155253510" className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-center text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red">
        قیمت روز · تماس
      </a>
    );
  }

  if (existing) {
    const stepperMax = remaining >= 0 ? Math.max(1, Math.min(existing.maxQty, remaining)) : existing.maxQty;
    return (
      <div className="mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-tart-charcoal/10 bg-white p-1">
        <button
          type="button"
          onClick={() => {
            if (existing.qty <= 1) remove(productId);
            else update(productId, existing.qty - 1);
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
          onClick={() => update(productId, existing.qty + 1)}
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
      <button type="button" disabled className="mt-3 min-h-12 w-full rounded-xl bg-tart-charcoal/10 px-3 py-2.5 text-xs font-bold text-tart-muted">
        {remaining > 0 ? "موجودی کمتر از حداقل سفارش" : "ناموجود امروز"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        add({ productId, slug, name, price, maxQty: maxAvailable, image }, minimum);
        setAdded(true);
        window.setTimeout(() => setAdded(false), 1400);
      }}
      className={`motion-press mt-3 min-h-12 w-full rounded-xl px-3 py-2.5 text-xs font-bold transition duration-150 active:scale-[.97] ${
        added ? "bg-tart-green text-white" : "bg-tart-red/8 text-tart-red-dark hover:bg-tart-red hover:text-white"
      }`}
    >
      {added ? "به سبد اضافه شد ✓" : minimum > 1 ? `افزودن ${minimum.toLocaleString("fa-IR")} عدد` : "افزودن به سبد"}
    </button>
  );
}
