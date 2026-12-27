"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { faNumber } from "@/lib/money";

type BottomNavItem = {
  href: string;
  label: string;
  active: boolean;
  badge?: string | null;
  icon: ReactNode;
};

/** نوار سریع پایین صفحه در موبایل: فقط کارهای اصلی سفارش و پیگیری */
export default function StoreBottomNav({ isSignedIn }: { isSignedIn: boolean }) {
  const pathname = usePathname();
  const { count, ready } = useCart();
  const showCount = ready && count > 0;

  const items: BottomNavItem[] = [
    {
      href: "/",
      label: "فروشگاه",
      active: pathname === "/",
      icon: (
        <>
          <path d="m4 11 8-7 8 7v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z" />
          <path d="M10 21v-6h4v6" />
        </>
      )
    },
    {
      href: "/products",
      label: "نان‌ها",
      active: pathname.startsWith("/products"),
      icon: (
        <>
          <path d="M6 8h12l1 12H5L6 8Z" />
          <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
        </>
      )
    },
    {
      href: "/cart",
      label: "سبد خرید",
      active: pathname.startsWith("/cart"),
      badge: showCount ? faNumber(count) : null,
      icon: (
        <>
          <path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6" />
          <circle cx="10" cy="19.5" r="1.2" />
          <circle cx="18" cy="19.5" r="1.2" />
        </>
      )
    },
    {
      href: "/track",
      label: "پیگیری",
      active: pathname.startsWith("/track") || pathname.startsWith("/orders"),
      icon: (
        <>
          <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" />
          <path d="M9 8h6M9 12h6" />
        </>
      )
    },
    {
      href: isSignedIn ? "/account" : "/login",
      label: isSignedIn ? "حساب" : "ورود",
      active: pathname.startsWith("/account") || pathname.startsWith("/login"),
      icon: (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 20c1.2-3.5 4-5.5 7.5-5.5s6.3 2 7.5 5.5" />
        </>
      )
    }
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(8px+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 md:hidden">
      <nav
        aria-label="نوار سریع سفارش"
        className="pointer-events-auto flex w-full max-w-lg items-stretch gap-0.5 rounded-[28px] border border-white/70 bg-white/85 p-1.5 shadow-[0_20px_44px_-14px_rgba(23,19,16,.42),inset_0_1px_0_rgba(255,255,255,.9)] backdrop-blur-2xl backdrop-saturate-150"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            prefetch={true}
            data-cart-target={item.href === "/cart" ? "nav" : undefined}
            aria-current={item.active ? "page" : undefined}
            className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] py-1.5 text-[10px] font-bold transition-all duration-300 ${
              item.active
                ? "bg-[linear-gradient(165deg,#d92626_0%,#c91f1f_58%,#941515_100%)] text-white shadow-[0_12px_22px_-10px_rgba(201,31,31,.75)]"
                : "text-tart-ink-soft hover:bg-tart-cream/70 hover:text-tart-ink"
            }`}
          >
            <span className="relative grid h-6 w-9 place-items-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
                {item.icon}
              </svg>
              {item.badge && (
                <span className="absolute -left-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-tart-gold px-1 font-nums text-[9px] font-bold leading-none text-[#1f1710] shadow-[0_4px_10px_-4px_rgba(0,0,0,.5)]">
                  {item.badge}
                </span>
              )}
            </span>
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
