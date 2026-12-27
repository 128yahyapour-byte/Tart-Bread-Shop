"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

type StoreCategory = { id: string; name: string; slug: string };

type NavLink = { href: string; label: string; hint?: string };

type NavMenu = {
  id: string;
  label: string;
  /** پنل دسته‌بندی‌ها: فهرست دسته‌ها بالای پیوندهای منو */
  categories?: boolean;
  links: NavLink[];
};

/**
 * ناوبری دسکتاپ فروشگاه: اقلام اصلی سفارش در یک نگاه و باقی صفحه‌ها
 * (مجتمع، راهنما، حساب) داخل منوهای کشویی تا هدر شلوغ نشود.
 */
export default function StoreDesktopNav({
  categories,
  isSignedIn,
  hasApprovedB2B
}: {
  categories: StoreCategory[];
  isSignedIn: boolean;
  hasApprovedB2B: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  /* با تغییر صفحه، منوی باز بسته می‌شود */
  useEffect(() => {
    setOpen(null);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (!navRef.current) return;
      if (event.target instanceof Node && !navRef.current.contains(event.target)) setOpen(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const menus: NavMenu[] = [
    {
      id: "breads",
      label: "نان‌ها",
      categories: true,
      links: [
        { href: "/products", label: "همهٔ نان‌ها" },
        { href: "/schedule", label: "برنامهٔ پخت روزانه" },
        { href: "/products?availability=today", label: "موجود امروز" }
      ]
    },
    {
      id: "orders",
      label: "سفارش و حساب",
      links: [
        { href: "/track", label: "پیگیری سفارش", hint: "با شمارهٔ سفارش" },
        ...(isSignedIn
          ? [
              { href: "/account/orders", label: "سفارش‌های من" },
              { href: "/account/subscriptions", label: "اشتراک هفتگی نان" },
              { href: "/account", label: "حساب من" }
            ]
          : [{ href: "/login", label: "ورود به حساب", hint: "با کد پیامکی" }]),
        { href: "/cart", label: "سبد خرید" }
      ]
    },
    {
      id: "society",
      label: "مجتمع",
      links: [
        { href: "/about", label: "دربارهٔ مجتمع" },
        { href: "/about-founder", label: "دربارهٔ بنیان‌گذار" },
        { href: "/honors", label: "افتخارات" },
        { href: "/blog", label: "مجلهٔ نان تارت" },
        { href: "/testimonials", label: "بازخورد مشتریان" },
        { href: "/b2b", label: "فروش عمده و نانوایی‌های کاشمر" },
        ...(hasApprovedB2B ? [{ href: "/account/b2b", label: "سبد عمده‌فروشی" }] : [])
      ]
    },
    {
      id: "help",
      label: "راهنما",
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
    <nav ref={navRef} aria-label="ناوبری اصلی" className="hidden items-center gap-0.5 lg:flex">
      {menus.map((menu) => {
        const isOpen = open === menu.id;
        const panelId = `store-nav-${menu.id}`;
        return (
          <div key={menu.id} className="relative">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : menu.id)}
              aria-expanded={isOpen}
              aria-haspopup="true"
              aria-controls={panelId}
              className={`inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-[13px] font-bold transition-all duration-200 ${
                isOpen
                  ? "bg-[linear-gradient(180deg,rgba(201,31,31,.12),rgba(200,138,59,.16))] text-tart-red-dark shadow-[inset_0_0_0_1px_rgba(201,31,31,.18)]"
                  : "text-tart-ink-soft hover:bg-tart-wheat/50 hover:text-tart-ink"
              }`}
            >
              {menu.label}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {isOpen && (
              <div
                id={panelId}
                className={`tart-dropdown-panel absolute right-0 top-[calc(100%+10px)] z-50 overflow-hidden rounded-[24px] border border-white/70 bg-[linear-gradient(180deg,rgba(255,255,255,.95),rgba(252,247,238,.95))] p-3 shadow-[0_28px_60px_-24px_rgba(23,19,16,.45)] backdrop-blur-2xl backdrop-saturate-150 ${
                  menu.categories ? "w-[22rem]" : "w-60"
                }`}
              >
                {menu.categories && (
                  <>
                    <p className="px-2 pb-1.5 text-[11px] font-bold text-tart-muted">دسته‌بندی نان‌ها</p>
                    <div className="grid grid-cols-2 gap-1">
                      {categories.map((category) => (
                        <Link
                          key={category.id}
                          href={`/products?category=${encodeURIComponent(category.id)}`}
                          prefetch={true}
                          onClick={() => setOpen(null)}
                          className="flex min-h-11 items-center rounded-[14px] px-2.5 text-[13px] font-semibold text-tart-ink transition-colors hover:bg-tart-red/8 hover:text-tart-red-dark"
                        >
                          {category.name}
                        </Link>
                      ))}
                    </div>
                    <div className="my-2 h-px bg-tart-line" />
                  </>
                )}
                <div className="grid gap-0.5">
                  {menu.links.map((link) => (
                    <Link
                      key={`${menu.id}-${link.href}-${link.label}`}
                      href={link.href}
                      prefetch={true}
                      onClick={() => setOpen(null)}
                      className="flex min-h-11 flex-col justify-center rounded-[14px] px-2.5 py-1 text-[13px] font-semibold text-tart-ink transition-colors hover:bg-tart-red/8 hover:text-tart-red-dark"
                    >
                      <span>{link.label}</span>
                      {link.hint && <span className="text-[11px] font-normal text-tart-muted">{link.hint}</span>}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
