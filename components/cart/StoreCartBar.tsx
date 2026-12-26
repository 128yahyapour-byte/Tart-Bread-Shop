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
    <div className="tart-sticky-bar tart-sticky-up fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-50 flex items-center gap-2 border-t border-tart-line bg-tart-cream/95 px-3 py-2.5 backdrop-blur-xl md:bottom-5 md:left-1/2 md:right-auto md:w-[min(760px,calc(100%-40px))] md:-translate-x-1/2 md:rounded-full md:border md:px-3 md:py-2 md:shadow-hover">
      <Link
        href="/cart"
        data-view-transition="product-cart"
        className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-control border border-tart-line-strong bg-tart-surface px-3 text-[13px] font-bold text-tart-ink transition-colors hover:border-tart-accent/40 md:rounded-full"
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
        className="motion-press flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-control bg-tart-red px-4 text-[13px] font-bold text-white transition-colors hover:bg-tart-red-dark md:rounded-full md:flex-none"
      >
        ادامه و پرداخت
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      </Link>
    </div>
  );
}
