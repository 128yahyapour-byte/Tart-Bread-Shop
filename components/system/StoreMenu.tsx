"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { shopNav } from "@/lib/shop-content";

const infoLinks = [
  { href: "/info", label: "اطلاعات" },
  { href: "/about", label: "درباره ما" },
  { href: "/about-founder", label: "دربارهٔ بنیان‌گذار" },
  { href: "/honors", label: "افتخارات" },
  { href: "/schedule", label: "برنامهٔ پخت روزانه" },
  { href: "/blog", label: "وبلاگ" },
  { href: "/contact", label: "تماس با ما" },
  { href: "/faq", label: "پرسش‌های متداول" },
  { href: "/track", label: "پیگیری سفارش" }
];

/** منوی کشویی فروشگاه برای همهٔ لینک‌های غیر از دسته‌بندی محصولات */
export default function StoreMenu({
  isSignedIn,
  hasApprovedB2B
}: {
  isSignedIn: boolean;
  hasApprovedB2B: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { count, ready } = useCart();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="منوی سایت"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="store-menu-panel"
        className="grid h-12 w-12 place-items-center rounded-control border border-tart-line bg-tart-surface text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="7" cy="6" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="18" r="1" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="store-menu-title">
          <button type="button" aria-label="بستن منوی سایت" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-tart-charcoal/40 backdrop-blur-sm" />
          <aside id="store-menu-panel" className="absolute inset-y-0 right-0 flex w-[min(88vw,360px)] flex-col overflow-y-auto bg-[#15110e] p-5 text-[#f8f1e4] shadow-[0_16px_48px_rgba(0,0,0,.38)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-bold text-[#e3b36f]">نان تارت کاشمر</p>
                <h2 id="store-menu-title" className="mt-1 text-lg font-extrabold text-[#f8f1e4]">منوی سایت</h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label="بستن منو"
                className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/5 text-lg text-[#f8f1e4] transition-colors hover:bg-white/10"
              >
                ×
              </button>
            </div>

            <nav aria-label="منوی اصلی" className="mt-4 space-y-1">
              {shopNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className="flex min-h-12 items-center rounded-xl px-3 text-[15px] font-semibold text-[#f3e9da] transition-colors hover:bg-white/6 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
              {hasApprovedB2B && (
                <Link href="/account/b2b" onClick={close} className="flex min-h-12 items-center rounded-xl px-3 text-[15px] font-semibold text-[#e3b36f] transition-colors hover:bg-white/6">
                  سبد عمده‌فروشی
                </Link>
              )}
              {ready && count > 0 && (
                <Link href="/cart" onClick={close} className="flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 text-[15px] font-semibold text-[#f3e9da] transition-colors hover:bg-white/6">
                  <span>سبد خرید</span>
                  <span className="rounded-full bg-tart-red px-2.5 py-0.5 font-nums text-[11px] font-semibold text-white">{count.toLocaleString("fa-IR")}</span>
                </Link>
              )}
              <Link
                href={isSignedIn ? "/account" : "/login"}
                onClick={close}
                className="flex min-h-12 items-center rounded-xl px-3 text-[15px] font-semibold text-[#f3e9da] transition-colors hover:bg-white/6 hover:text-white"
              >
                {isSignedIn ? "حساب من" : "ورود به حساب"}
              </Link>
            </nav>

            <div className="my-5 h-px bg-white/10" />

            <p className="px-3 pb-2 text-[10px] font-bold text-[#e3b36f]">اطلاعات و دسترسی‌ها</p>
            <nav aria-label="اطلاعات" className="space-y-0.5">
              {infoLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className="flex min-h-11 items-center rounded-xl px-3 text-[13px] font-medium text-[#cfc2b2] transition-colors hover:bg-white/6 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
              <a href="tel:+985155253510" className="mt-2 flex min-h-12 items-center rounded-xl border border-white/15 px-3 text-sm font-bold text-[#e3b36f]">
                ۰۵۱-۵۵۲۵۳۵۱۰
              </a>
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}
