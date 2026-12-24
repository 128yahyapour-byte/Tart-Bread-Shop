import Link from "next/link";
import { CartProvider } from "@/components/cart/CartProvider";
import CartBadge from "@/components/cart/CartBadge";
import ViewTransitions from "@/components/system/ViewTransitions";
import BrandMark from "@/components/system/BrandMark";
import StoreSearch from "@/components/system/StoreSearch";
import { shopNav, contentSubmenu } from "@/lib/shop-content";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getB2BBuyer } from "@/lib/b2b";
import { toJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import { loadActiveAnnouncement, type AnnouncementItem } from "@/lib/announcements";
import AnnouncementBar from "@/components/system/AnnouncementBar";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const buyer = session && supabase ? await getB2BBuyer(supabase, session.customer.id) : null;
  const hasApprovedB2B = buyer?.status === "approved";
  /* سال جاری شمسی در پابرگ با تقویم جلالی هم‌گام می‌ماند */
  const jalaliYear = faNumber(toJalali(new Date()).jy);
  /* نوار اطلاعیهٔ فروشگاه: فقط وقتی چیزی در بازهٔ امروز فعال است */
  let announcement: AnnouncementItem | null = null;
  if (supabase) {
    try {
      announcement = await loadActiveAnnouncement(supabase);
    } catch {
      announcement = null;
    }
  }

  return (
    <CartProvider>
      <ViewTransitions />
      <div className="flex min-h-dvh flex-col pb-[calc(108px+env(safe-area-inset-bottom))] md:pb-0">
        <a href="#main" className="fixed -top-16 left-1/2 z-50 -translate-x-1/2 rounded-b-2xl bg-tart-red px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_32px_rgba(217,38,38,.35)] focus:top-0 focus:outline-none focus:ring-2 focus:ring-tart-charcoal/40">
          رفتن به محتوای اصلی
        </a>
        <header id="store-header" data-print-hide className="sticky top-0 z-40 border-b border-tart-charcoal/5 bg-tart-cream shadow-[0_1px_0_rgba(26,26,26,.04)]">
          <Link
            href="/about"
            aria-label="آشنایی با مجتمع نان تارت"
            className="flex min-h-12 items-center justify-center gap-2 border-b border-tart-charcoal/10 bg-tart-charcoal px-4 py-2 text-xs font-bold text-tart-cream transition hover:bg-tart-charcoal/90"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 text-tart-gold">
              <path d="M4 21V9.5L12 4l8 5.5V21" />
              <path d="M9 21v-5.5h6V21" />
              <path d="M9.5 11.5h5" />
            </svg>
            مجتمع نان تارت
            <span aria-hidden="true" className="text-tart-gold">←</span>
          </Link>
          <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-5">
            <BrandMark />
            <nav aria-label="ناوبری اصلی" className="hidden items-center gap-2 lg:flex">
              {shopNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-12 items-center justify-center rounded-full px-3 py-2 text-[13px] font-semibold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
                >
                  {item.label}
                </Link>
              ))}
              {hasApprovedB2B && (
                <Link
                  href="/account/b2b"
                  className="inline-flex min-h-12 items-center justify-center rounded-full px-3 py-2 text-[13px] font-semibold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
                >
                  سبد عمده‌فروشی
                </Link>
              )}
              <div className="group relative">
                <Link
                  href="/info"
                  aria-haspopup="true"
                  className="inline-flex min-h-12 items-center justify-center rounded-full px-3 py-2 text-[13px] font-semibold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
                >
                  اطلاعات
                </Link>
                <div className="invisible absolute right-0 top-full z-50 pt-2 opacity-0 transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                  <div className="w-48 rounded-2xl border border-tart-charcoal/8 bg-white p-2 shadow-[0_12px_40px_rgba(26,26,26,.14)]">
                    {contentSubmenu.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex min-h-12 items-center rounded-xl px-3 py-2 text-[13px] font-semibold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </nav>
            <div className="flex items-center gap-2">
              <StoreSearch />
              <a
                href="tel:+985155253510"
                className="hidden min-h-12 items-center justify-center rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red xl:inline-flex"
              >
                ۰۵۱-۵۵۲۵۳۵۱۰
              </a>
              <Link
                href="/account"
                className="hidden min-h-12 items-center justify-center rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red sm:inline-flex"
              >
                حساب من
              </Link>
              <Link href="/cart" data-view-transition="product-cart" className="flex min-h-12 min-w-12 flex-none items-center justify-center gap-1.5 rounded-full bg-tart-red px-3 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark sm:gap-2 sm:px-4 sm:text-sm">
                <span className="hidden sm:inline">سبد خرید</span>
                <span className="sm:hidden">سبد</span>
                <CartBadge />
              </Link>
            </div>
          </div>
          <nav aria-label="ناوبری موبایل" className="flex gap-2 overflow-x-auto border-t border-tart-charcoal/5 px-4 py-2 lg:hidden">
            {shopNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 py-2 text-xs font-bold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
              >
                {item.label}
              </Link>
            ))}
            {hasApprovedB2B && (
              <Link
                href="/account/b2b"
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 py-2 text-xs font-bold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
              >
                سبد عمده‌فروشی
              </Link>
            )}
            <Link
              href="/info"
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full px-3 py-2 text-xs font-bold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
            >
              اطلاعات
            </Link>
          </nav>
        </header>
        {announcement && <AnnouncementBar announcement={announcement} />}
        <main id="main" className="flex-1">{children}</main>
        <footer data-print-hide className="mt-16 bg-tart-charcoal pb-[calc(92px+env(safe-area-inset-bottom))] pt-14 text-[#efe6d8] md:pb-8">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <strong className="text-white">مجتمع نان تارت</strong>
              <p className="mt-3 max-w-xs text-sm leading-8 text-[#cabfb0]">
                ما نام کاشمر را با نان کاشمر پرآوازه می‌کنیم. پخت با عشق از سال ۱۳۸۹؛ نخستین واحد تولیدی
                کاشمر با مجوز بهداشتی دانشگاه علوم پزشکی و آزمایشگاه کنترل کیفیت.
              </p>
              <p className="mt-4 text-sm font-bold text-[#f2b0b0]">پخت با عشق · کاشمر · از ۱۳۸۹</p>
            </div>
            <div>
              <h2 className="mb-3 text-sm font-extrabold text-white">مجتمع</h2>
              <ul className="space-y-2 text-sm text-[#cabfb0]">
                <li><Link href="/about" className="inline-flex min-h-11 items-center hover:text-white">مجتمع نان تارت</Link></li>
                <li><Link href="/about-founder" className="inline-flex min-h-11 items-center hover:text-white">محمد یحیی‌پور</Link></li>
                <li><Link href="/honors" className="inline-flex min-h-11 items-center hover:text-white">افتخارات و فعالیت صنفی</Link></li>
                <li><Link href="/schedule" className="inline-flex min-h-11 items-center hover:text-white">برنامهٔ پخت روزانه</Link></li>
              </ul>
            </div>
            <div>
              <h2 className="mb-3 text-sm font-extrabold text-white">دسترسی سریع و اطلاعات</h2>
              <ul className="space-y-2 text-sm text-[#cabfb0]">
                <li><Link href="/products" className="inline-flex min-h-11 items-center hover:text-white">نان‌های تارت</Link></li>
                <li><Link href="/b2b" className="inline-flex min-h-11 items-center hover:text-white">فروش عمده و نانوایی‌های کاشمر</Link></li>
                <li><Link href="/faq" className="inline-flex min-h-11 items-center hover:text-white">پرسش‌های متداول</Link></li>
                <li><Link href="/testimonials" className="inline-flex min-h-11 items-center hover:text-white">بازخورد مشتریان</Link></li>
                <li><Link href="/blog" className="inline-flex min-h-11 items-center hover:text-white">مجلهٔ نان تارت</Link></li>
                <li><Link href="/shipping" className="inline-flex min-h-11 items-center hover:text-white">ارسال و بازگشت</Link></li>
                <li><Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-white">حریم خصوصی</Link></li>
                <li><Link href="/terms" className="inline-flex min-h-11 items-center hover:text-white">قوانین استفاده و خرید</Link></li>
              </ul>
            </div>
            <div>
              <h2 className="mb-3 text-sm font-extrabold text-white">تماس</h2>
              <ul className="space-y-2 text-sm text-[#cabfb0]">
                <li><a href="tel:+985155253510" className="font-bold text-[#f2b0b0]">۰۵۱-۵۵۲۵۳۵۱۰</a></li>
                <li>کاشمر، بلوار سید مرتضی، انتهای میلان، سازمان تعاون روستایی</li>
                <li>هر روز، از ۶:۰۰ تا ۲۲:۰۰</li>
                <li className="flex gap-3 pt-1">
                  <a href="https://instagram.com/nantart" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-white">اینستاگرام</a>
                  <a href="https://t.me/nantart" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-white">تلگرام</a>
                  <Link href="/contact" className="inline-flex min-h-11 items-center hover:text-white">صفحهٔ تماس</Link>
                </li>
                <li className="font-latin text-xs tracking-[0.18em] text-[#a99e90]">TART BREAD · KASHMAR</li>
              </ul>
            </div>
          </div>
          <div className="mx-auto mt-10 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 pt-5 text-xs text-[#a99e90]">
            <span>© {jalaliYear} مجتمع نان تارت · کاشمر</span>
            <span>طراحی شده توسط <a href="https://128y.ir" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-bold hover:text-white">۱۲۸Y</a></span>
            <a href="#main" className="inline-flex min-h-11 items-center hover:text-white">بازگشت به بالا ↑</a>
          </div>
        </footer>
        <nav aria-label="نوار سریع سفارش" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-tart-charcoal/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <Link href="/" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold text-tart-charcoal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5"><path d="m4 11 8-7 8 7v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z" /><path d="M10 21v-6h4v6" /></svg>
            فروشگاه
          </Link>
          <Link href="/products" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold text-tart-charcoal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5"><path d="M6 8h12l1 12H5L6 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>
            محصولات
          </Link>
          <Link href="/cart" data-view-transition="product-cart" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold text-tart-red-dark">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5"><path d="M3 4h2l2.1 10.1a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="19.5" r="1.2" /><circle cx="18" cy="19.5" r="1.2" /></svg>
            <span className="flex items-center gap-1">سبد <CartBadge /></span>
          </Link>
          <Link href="/info" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-bold text-tart-charcoal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5"><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 7.5h.01" /></svg>
            اطلاعات
          </Link>
        </nav>
      </div>
    </CartProvider>
  );
}
