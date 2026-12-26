"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { faNumber, formatToman } from "@/lib/money";

const HIDDEN_PREFIXES = [
  "/cart",
  "/checkout",
  "/account",
  "/orders",
  "/login",
  "/forgot-password",
  "/payments",
  "/b2b"
];

/**
 * نوار شناور سبد خرید: وقتی محصولی در سبد است، در همهٔ صفحه‌های فروشگاه
 * (به‌جز سبد و تسویه) جمع مبلغ و دکمهٔ ادامهٔ پرداخت را در دسترس نگه می‌دارد.
 */
export default function StoreCartBar() {
  const pathname = usePathname();
  const { count, ready, items } = useCart();

  if (!ready || count <= 0) return null;
  if (HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div className="tart-sticky-bar tart-sticky-up fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-50 flex items-center gap-2 rounded-full border border-white/70 bg-white/90 px-2 py-2 shadow-[0_20px_44px_-14px_rgba(23,19,16,.42),inset_0_1px_0_rgba(255,255,255,.9)] backdrop-blur-2xl backdrop-saturate-150 md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[min(760px,calc(100%-40px))] md:-translate-x-1/2">
      <Link
        href="/cart"
        data-view-transition="product-cart"
        data-cart-target="bar"
        className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full border border-tart-line bg-tart-surface px-3 text-[13px] font-bold text-tart-ink transition-colors hover:border-tart-accent/40"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5 flex-none">
          <path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6" />
          <circle cx="10" cy="19.5" r="1.2" />
          <circle cx="18" cy="19.5" r="1.2" />
        </svg>
        <span>سبد خرید</span>
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-tart-red px-1.5 font-nums text-[11px] font-bold leading-none text-white" aria-live="polite">
          {faNumber(count)}
        </span>
        {subtotal > 0 && (
          <span className="hidden truncate font-nums text-xs font-semibold text-tart-muted sm:inline">
            {formatToman(subtotal, false)} تومان
          </span>
        )}
      </Link>
      <Link
        href="/checkout"
        className="motion-press flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-[linear-gradient(165deg,#d92626_0%,#c91f1f_58%,#941515_100%)] px-4 text-[13px] font-bold text-white shadow-[0_12px_24px_-10px_rgba(201,31,31,.8)] transition-all hover:brightness-110 md:flex-none"
      >
        ادامه و پرداخت
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      </Link>
    </div>
  );
}
