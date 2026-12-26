"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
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
    <div className="space-y-3 rounded-2xl border border-tart-line bg-tart-surface p-5 shadow-soft">
      <div className="flex items-center justify-between text-sm">
        <strong className="font-nums text-xl font-semibold text-tart-accent-strong">{formatToman(price)}</strong>
        <span className={`inline-flex items-center gap-1.5 font-nums text-xs font-medium ${remaining >= 0 && remaining <= 5 ? "text-tart-accent-strong" : "text-tart-green"}`}>
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
          {remaining === 0 ? "ناموجود امروز" : remaining < 0 ? "موجود" : `${remaining.toLocaleString("fa-IR")} عدد برای امروز`}
        </span>
      </div>

      {canOrder ? (
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-tart-ink-soft">تعداد</span>
          <div className="flex items-center gap-1 rounded-control border border-tart-line p-1">
            <button type="button" onClick={() => setQty((value) => Math.max(minQty, value - 1))} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-tart-cream" aria-label="کم کردن">−</button>
            <span className="w-10 text-center font-nums font-semibold">{qty.toLocaleString("fa-IR")}</span>
            <button type="button" onClick={() => setQty((value) => Math.min(limit, value + 1))} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-tart-cream" aria-label="زیاد کردن">+</button>
          </div>
          <span className="text-xs text-tart-muted">حداکثر {limit.toLocaleString("fa-IR")} عدد</span>
        </div>
      ) : (
        <p className="rounded-control bg-tart-accent-soft px-3 py-2 text-xs leading-6 text-tart-accent-strong">
          {remaining === 0 ? "این محصول امروز موجود نیست" : `حداقل سفارش ${minQty.toLocaleString("fa-IR")} عدد است و موجودی امروز کافی نیست`}
        </p>
      )}

      {status && (
        <p role="status" className={`tart-fade-in rounded-control px-3 py-2 text-xs font-semibold ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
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
          add({ productId, slug, name, price, maxQty: limit, image }, qty);
          setStatus({ type: "ok", text: "به سبد اضافه شد" });
          window.setTimeout(() => setStatus(null), 2500);
        }}
        className="motion-press min-h-12 w-full rounded-control bg-tart-accent px-4 font-semibold text-white shadow-soft transition-colors duration-150 hover:bg-tart-accent-strong active:scale-[.98] disabled:opacity-50"
      >
        {!canOrder ? "سفارش آنلاین ممکن نیست" : "افزودن به سبد خرید"}
      </button>
    </div>
  );
}
