"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCart } from "@/components/cart/CartProvider";
import { faNumber } from "@/lib/money";

type StoreCategory = { id: string; name: string; slug: string };

type MenuGroup = {
  id: string;
  title: string;
  links: { href: string; label: string; hint?: string }[];
};

/**
 * منوی کشویی فروشگاه برای موبایل و تبلت: کارهای سفارش بالا، دسته‌بندی نان‌ها
 * و بقیهٔ صفحه‌ها در بخش‌های تاشو تا مشتری سریع به سفارش برسد.
 */
export default function StoreMenu({
  isSignedIn,
  hasApprovedB2B,
  categories
}: {
  isSignedIn: boolean;
  hasApprovedB2B: boolean;
  categories: StoreCategory[];
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>("breads");
  const { count, ready } = useCart();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  /* لایهٔ منو به بدنهٔ صفحه پرتال می‌شود تا بلور هدر و لایه‌بندی آن کادر منو را محدود نکند */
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
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")
        ).filter((element) => element.tabIndex >= 0);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups: MenuGroup[] = [
    {
      id: "breads",
      title: "نان‌های تارت",
      links: [
        { href: "/products", label: "همهٔ نان‌ها" },
        ...categories.map((category) => ({
          href: `/products?category=${encodeURIComponent(category.id)}`,
          label: category.name
        })),
        { href: "/products?availability=today", label: "موجود امروز" },
        { href: "/schedule", label: "برنامهٔ پخت روزانه" }
      ]
    },
    {
      id: "orders",
      title: "سفارش و حساب",
      links: [
        { href: "/track", label: "پیگیری سفارش", hint: "با شمارهٔ سفارش" },
        ...(isSignedIn
          ? [
              { href: "/account/orders", label: "سفارش‌های من" },
              { href: "/account/subscriptions", label: "اشتراک هفتگی نان" },
              { href: "/account/favorites", label: "نان‌های محبوب من" },
              { href: "/account", label: "حساب من" }
            ]
          : [{ href: "/login", label: "ورود به حساب", hint: "با کد پیامکی" }])
      ]
    },
    {
      id: "society",
      title: "مجتمع و فروش عمده",
      links: [
        { href: "/about", label: "دربارهٔ مجتمع" },
        { href: "/about-founder", label: "دربارهٔ بنیان‌گذار" },
        { href: "/honors", label: "افتخارات" },
        { href: "/blog", label: "مجلهٔ نان تارت" },
        { href: "/testimonials", label: "بازخورد مشتریان" },
        { href: "/b2b", label: "نانوایی‌های کاشمر و فروش عمده" },
        ...(hasApprovedB2B ? [{ href: "/account/b2b", label: "سبد عمده‌فروشی" }] : [])
      ]
    },
    {
      id: "help",
      title: "راهنما و قوانین",
      links: [
        { href: "/faq", label: "پرسش‌های متداول" },
        { href: "/contact", label: "تماس با ما" },
        { href: "/shipping", label: "شرایط ارسال و بازگشت" },
        { href: "/terms", label: "قوانین استفاده و خرید" },
        { href: "/privacy", label: "حریم خصوصی" },
        { href: "/info", label: "همهٔ اطلاعات" }
      ]
    }
  ];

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
        className="grid h-12 w-12 place-items-center rounded-control border border-tart-line bg-tart-surface text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong lg:hidden"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="7" cy="6" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="18" r="1" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {open &&
        mounted &&
        createPortal(
          <div className="store-portal fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="store-menu-title">
          <button
            type="button"
            aria-label="بستن منوی سایت"
            onClick={close}
            className="tart-fade-in absolute inset-0 h-full w-full cursor-default bg-tart-charcoal/45 backdrop-blur-sm"
          />
          <aside
            ref={panelRef}
            id="store-menu-panel"
            className="tart-drawer absolute inset-y-0 right-0 flex w-[min(90vw,380px)] flex-col overflow-y-auto overscroll-contain bg-[#15110e] p-5 text-[#f8f1e4] shadow-[0_16px_48px_rgba(0,0,0,.38)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-bold text-[#e3b36f]">نان تارت کاشمر</p>
                <h2 id="store-menu-title" className="mt-1 text-lg font-extrabold text-[#f8f1e4]">منوی فروشگاه</h2>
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

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link
                href="/products"
                prefetch={true}
                onClick={close}
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#c91f1f] px-3 text-sm font-extrabold text-white transition-colors hover:bg-[#a81b1b]"
              >
                سفارش نان امروز
              </Link>
              <Link
                href="/cart"
                prefetch={true}
                onClick={close}
                className="flex min-h-14 items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 text-sm font-bold text-[#f3e9da] transition-colors hover:bg-white/10"
              >
                <span>سبد خرید</span>
                {ready && count > 0 && (
                  <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#e3b36f] px-1.5 font-nums text-[11px] font-bold leading-none text-[#15110e]">
                    {faNumber(count)}
                  </span>
                )}
              </Link>
              <Link
                href="/track"
                prefetch={true}
                onClick={close}
                className="flex min-h-12 items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-[#f3e9da] transition-colors hover:bg-white/10"
              >
                پیگیری سفارش
              </Link>
              <Link
                href={isSignedIn ? "/account" : "/login"}
                prefetch={true}
                onClick={close}
                className="flex min-h-12 items-center justify-center rounded-2xl border border-white/15 bg-white/5 px-3 text-[13px] font-semibold text-[#f3e9da] transition-colors hover:bg-white/10"
              >
                {isSignedIn ? "حساب من" : "ورود به حساب"}
              </Link>
            </div>

            <nav aria-label="منوی اصلی" className="mt-4 space-y-1.5">
              {groups.map((group) => {
                const expanded = openGroup === group.id;
                const bodyId = `store-menu-group-${group.id}`;
                return (
                  <div key={group.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                    <button
                      type="button"
                      onClick={() => setOpenGroup(expanded ? null : group.id)}
                      aria-expanded={expanded}
                      aria-controls={bodyId}
                      className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-right text-[14px] font-bold text-[#f3e9da] transition-colors hover:bg-white/5"
                    >
                      {group.title}
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={`h-4 w-4 flex-none text-[#e3b36f] transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    <div
                      id={bodyId}
                      className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className={group.id === "breads" ? "grid grid-cols-2 gap-1 px-2 pb-2" : "grid gap-0.5 px-2 pb-2"}>
                          {group.links.map((item) => (
                            <Link
                              key={`${group.id}-${item.href}-${item.label}`}
                              href={item.href}
                              onClick={close}
                              tabIndex={expanded ? undefined : -1}
                              aria-hidden={expanded ? undefined : true}
                              className="flex min-h-11 flex-col justify-center rounded-xl px-3 py-1 text-[13px] font-medium text-[#cfc2b2] transition-colors hover:bg-white/8 hover:text-white"
                            >
                              <span>{item.label}</span>
                              {item.hint && <span className="text-[11px] font-normal text-[#9d8f7f]">{item.hint}</span>}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </nav>

            <a
              href="tel:+985155253510"
              className="mt-4 flex min-h-12 items-center justify-center rounded-2xl border border-[#e3b36f]/40 px-3 text-sm font-bold text-[#e3b36f] transition-colors hover:bg-[#e3b36f]/10"
            >
              تماس با مجتمع: ۰۵۱-۵۵۲۵۳۵۱۰
            </a>
          </aside>
        </div>,
        document.body
      )}
    </>
  );
}
