"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { formatToman } from "@/lib/money";

export default function CartView() {
  const { items, update, remove, clear, ready } = useCart();
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState<{ ok: boolean; message: string; discount: number; typeLabel?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountAmount = discount?.ok ? discount.discount : 0;
  const hasZeroPrice = items.some((item) => item.price === 0);

  async function applyCode() {
    if (!code.trim() || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          itemCounts: items.map((item) => ({ productId: item.productId, qty: item.qty }))
        })
      });
      const result = await response.json();
      setDiscount({
        ok: Boolean(result.ok),
        message: result.message ?? "اعتبارسنجی کد انجام نشد.",
        discount: result.discount ?? 0,
        typeLabel: result.typeLabel ?? ""
      });
    } catch {
      setDiscount({ ok: false, message: "ارتباط برقرار نشد؛ دوباره تلاش کنید.", discount: 0 });
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <p className="animate-pulse rounded-2xl bg-white p-10 text-center text-sm text-tart-muted">در حال بارگذاری سبد…</p>;
  }

  if (items.length === 0) {
    return (
      <div className="rounded-3xl border border-tart-charcoal/8 bg-white p-10 text-center">
        <h2 className="text-xl font-extrabold">سبدتان خالی است.</h2>
        <p className="mt-2 text-sm text-tart-muted">از میان نان‌های تازهٔ تارت انتخاب کنید.</p>
        <Link href="/products" className="mt-5 inline-block rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
          دیدن نان‌ها
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {hasZeroPrice && (
          <p className="rounded-2xl bg-tart-gold/10 p-3 text-xs leading-6 text-tart-brown">
            برخی اقلام «قیمت روز تماس» هستند و سفارش آنلاین نمی‌شوند؛ پیش از تسویه از سبد حذف‌شان کنید یا با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید.
          </p>
        )}
        {items.map((item) => (
          <div key={item.productId} className="flex items-center gap-4 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
            <div className="h-16 w-16 flex-none overflow-hidden rounded-xl bg-tart-wheat">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full w-full place-items-center font-latin text-[9px] text-tart-brown/60">TART</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/products/${item.slug}`} className="text-sm font-extrabold hover:text-tart-red">{item.name}</Link>
              <p className="font-nums text-xs text-tart-muted">
                {item.price > 0 ? `${formatToman(item.price, false)} × ${item.qty.toLocaleString("fa-IR")}` : "قیمت روز تماس"}
              </p>
              {item.remaining !== undefined && item.remaining >= 0 && (
                <p className={`mt-1 text-[10px] font-bold ${item.remaining === 0 ? "text-tart-red-dark" : "text-tart-muted"}`}>
                  {item.remaining === 0 ? "ناموجود امروز" : `${item.remaining.toLocaleString("fa-IR")} عدد باقی‌مانده امروز`}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-full border border-tart-charcoal/10 p-1">
              <button type="button" onClick={() => update(item.productId, item.qty - 1)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-tart-cream" aria-label="کم کردن">−</button>
              <span className="w-8 text-center font-nums text-sm font-bold">{item.qty.toLocaleString("fa-IR")}</span>
              <button type="button" onClick={() => update(item.productId, item.qty + 1)} disabled={item.qty >= item.maxQty} className="grid h-7 w-7 place-items-center rounded-full hover:bg-tart-cream disabled:cursor-not-allowed disabled:opacity-35" aria-label="زیاد کردن">+</button>
            </div>
            <strong className="w-24 text-left font-nums text-sm text-tart-red-dark">
              {item.price > 0 ? formatToman(item.price * item.qty, false) : "—"}
            </strong>
            <button type="button" onClick={() => remove(item.productId)} aria-label="حذف" className="rounded-full border border-tart-red/30 px-2.5 py-1 text-[10px] font-bold text-tart-red transition hover:bg-tart-red/8">
              حذف
            </button>
          </div>
        ))}
        <button type="button" onClick={() => clear()} className="text-xs font-bold text-tart-red-dark">
          خالی‌کردن سبد
        </button>
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-3 text-base font-extrabold">کد تخفیف</h2>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(event) => { setCode(event.target.value); setDiscount(null); }}
              placeholder="مثلاً WELCOME10"
              dir="ltr"
              className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm"
            />
            <button type="button" onClick={() => void applyCode()} disabled={busy} className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
              اعمال
            </button>
          </div>
          {discount && (
            <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-xs leading-6 ${discount.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
              {discount.message}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><strong className="font-nums">{formatToman(subtotal, false)}</strong></div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-tart-green"><span>تخفیف{discount?.ok && discount.typeLabel ? ` (${discount.typeLabel})` : ""}</span><strong className="font-nums">− {formatToman(discountAmount, false)}</strong></div>
            )}
            <div className="flex justify-between"><span className="text-tart-muted">هزینهٔ ارسال</span><span className="text-xs">در تسویه محاسبه می‌شود</span></div>
            <div className="flex justify-between border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
              <span>مبلغ نهایی</span>
              <span className="font-nums text-tart-red">{formatToman(Math.max(0, subtotal - discountAmount), false)}</span>
            </div>
          </div>
          <Link
            href="/checkout"
            className="mt-4 block rounded-full bg-tart-red py-3.5 text-center font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
          >
            ادامه به تسویه
          </Link>
        </div>
      </aside>
    </div>
  );
}
