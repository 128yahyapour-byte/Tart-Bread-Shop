"use client";

import { useState } from "react";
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
      <div className="rounded-2xl border border-tart-charcoal/8 bg-white p-5">
        <p className="text-sm leading-7 text-tart-muted">
          قیمت این محصول بر اساس نرخ روز اعلام می‌شود؛ برای سفارش با مجتمع تماس بگیرید.
        </p>
        <a href="tel:+985155253510" className="mt-3 block rounded-full bg-tart-red py-3 text-center text-sm font-bold text-white transition hover:bg-tart-red-dark">
          تماس: ۰۵۱-۵۵۲۵۳۵۱۰
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="flex items-center justify-between text-sm">
        <strong className="font-nums text-xl text-tart-red-dark">{formatToman(price)}</strong>
        <span className={`font-nums text-xs font-bold ${remaining >= 0 && remaining <= 5 ? "text-tart-red" : "text-tart-green"}`}>
          {remaining === 0 ? "ناموجود امروز" : remaining < 0 ? "موجود" : `${remaining.toLocaleString("fa-IR")} عدد برای امروز`}
        </span>
      </div>

      {canOrder ? (
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[#4a423a]">تعداد:</span>
          <div className="flex items-center gap-1 rounded-full border border-tart-charcoal/10 p-1">
            <button type="button" onClick={() => setQty((value) => Math.max(minQty, value - 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-tart-cream" aria-label="کم کردن">−</button>
            <span className="w-10 text-center font-nums font-bold">{qty.toLocaleString("fa-IR")}</span>
            <button type="button" onClick={() => setQty((value) => Math.min(limit, value + 1))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-tart-cream" aria-label="زیاد کردن">+</button>
          </div>
          <span className="text-[10px] text-tart-muted">حداکثر {limit.toLocaleString("fa-IR")} عدد</span>
        </div>
      ) : (
        <p className="rounded-xl bg-tart-gold/10 px-3 py-2 text-xs text-tart-brown">
          {remaining === 0 ? "این محصول امروز موجود نیست." : `حداقل سفارش ${minQty.toLocaleString("fa-IR")} عدد است و موجودی امروز کافی نیست.`}
        </p>
      )}

      {status && (
        <p role="status" className={`rounded-xl px-3 py-2 text-xs font-bold ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      <button
        type="button"
        disabled={!canOrder}
        onClick={() => {
          add({ productId, slug, name, price, maxQty: limit, image }, qty);
          setStatus({ type: "ok", text: "به سبد اضافه شد؛ سبد را از سربرگ ببینید." });
          window.setTimeout(() => setStatus(null), 2500);
        }}
        className="motion-press w-full rounded-full bg-tart-red py-3.5 font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition duration-150 hover:bg-tart-red-dark active:scale-[.98] disabled:opacity-50"
      >
        {!canOrder ? "سفارش آنلاین ممکن نیست" : "افزودن به سبد خرید"}
      </button>
    </div>
  );
}
