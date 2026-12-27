"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { faNumber } from "@/lib/money";

/** دکمهٔ سبد خرید در سربرگ دسکتاپ؛ در موبایل سبد خرید در نوار پایین صفحه است */
export default function HeaderCartLink() {
  const { count, ready } = useCart();
  const showCount = ready && count > 0;
  return (
    <Link
      href="/cart"
      prefetch={true}
      data-view-transition="product-cart"
      data-cart-target="header"
      aria-label={showCount ? `سبد خرید، ${faNumber(count)} قلم` : "سبد خرید"}
      className="relative hidden min-h-12 min-w-12 items-center justify-center gap-2 rounded-control border border-tart-line bg-tart-surface px-3 text-tart-ink transition-colors duration-200 hover:border-tart-accent/40 hover:text-tart-accent-strong md:inline-flex"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
        <path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6" />
        <circle cx="10" cy="19.5" r="1.2" />
        <circle cx="18" cy="19.5" r="1.2" />
      </svg>
      <span className="hidden text-xs font-bold sm:inline">سبد خرید</span>
      {showCount && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-tart-red px-1.5 font-nums text-[10px] font-bold leading-none text-white">
          {faNumber(count)}
        </span>
      )}
    </Link>
  );
}
