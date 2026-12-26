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
    <nav
      aria-label="نوار سریع سفارش"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-tart-charcoal/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold transition-colors duration-200 ${
            item.active ? "text-tart-red-dark" : "text-tart-ink-soft hover:text-tart-ink"
          }`}
        >
          {item.active && (
            <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-b-full bg-tart-red" />
          )}
          <span className={`relative grid h-6 w-9 place-items-center rounded-full transition-colors duration-200 ${item.active ? "bg-tart-red/10" : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
              {item.icon}
            </svg>
            {item.badge && (
              <span className="absolute -left-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-tart-red px-1 font-nums text-[9px] font-bold leading-none text-white">
                {item.badge}
              </span>
            )}
          </span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
