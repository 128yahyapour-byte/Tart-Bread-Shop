import Link from "next/link";
import { CartProvider } from "@/components/cart/CartProvider";
import ViewTransitions from "@/components/system/ViewTransitions";
import BrandMark from "@/components/system/BrandMark";
import StoreSearch from "@/components/system/StoreSearch";
import StoreMenu from "@/components/system/StoreMenu";
import StoreDesktopNav from "@/components/system/StoreDesktopNav";
import StoreCategoryNav from "@/components/system/StoreCategoryNav";
import StoreBottomNav from "@/components/system/StoreBottomNav";
import StoreCartBar from "@/components/cart/StoreCartBar";
import HeaderCartLink from "@/components/system/HeaderCartLink";
import HeaderScrollEffect from "@/components/system/HeaderScrollEffect";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getB2BBuyer } from "@/lib/b2b";
import { toJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import { loadActiveAnnouncement, type AnnouncementItem } from "@/lib/announcements";
import AnnouncementBar from "@/components/system/AnnouncementBar";
import { fallbackCategories } from "@/lib/catalog-fallback";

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
  /* دسته‌بندی محصولات برای نوار بالای فروشگاه */
  let categories: { id: string; name: string; slug: string }[] = [];
  if (supabase) {
    try {
      const { data } = await supabase.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order");
      categories = data ?? [];
    } catch {
      categories = [];
    }
  }
  if (!categories.length) {
    categories = fallbackCategories.map((category) => ({ id: category.id, name: category.name, slug: category.slug }));
  }

  return (
    <CartProvider>
      <ViewTransitions />
      <HeaderScrollEffect />
      <div className="store-scope store-shell flex min-h-dvh flex-col pb-[calc(108px+env(safe-area-inset-bottom))] md:pb-0">
        <a href="#main" className="fixed -top-16 left-1/2 z-50 -translate-x-1/2 rounded-b-2xl bg-tart-red px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_32px_rgba(217,38,38,.35)] focus:top-0 focus:outline-none focus:ring-2 focus:ring-tart-charcoal/40">
          رفتن به محتوای اصلی
        </a>
        <header id="store-header" data-print-hide className="sticky top-0 z-40 border-b border-tart-charcoal/8 bg-tart-cream/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-2 px-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-1 lg:gap-2">
              <BrandMark />
              <StoreDesktopNav
                categories={categories}
                isSignedIn={Boolean(session)}
                hasApprovedB2B={hasApprovedB2B}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <StoreSearch />
              <HeaderCartLink />
              <Link
                href={session ? "/account" : "/login"}
                aria-label={session ? "حساب من" : "ورود به حساب"}
                className="hidden min-h-12 min-w-12 items-center justify-center gap-2 rounded-control border border-tart-line bg-tart-surface px-3 text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-accent-strong md:inline-flex"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4.5 20c1.2-3.5 4-5.5 7.5-5.5s6.3 2 7.5 5.5" />
                </svg>
                <span className="hidden text-xs font-bold xl:inline">{session ? "حساب من" : "ورود"}</span>
              </Link>
              <StoreMenu
                isSignedIn={Boolean(session)}
                hasApprovedB2B={hasApprovedB2B}
                categories={categories}
              />
            </div>
          </div>
          <StoreCategoryNav categories={categories} />
        </header>
        {announcement && <AnnouncementBar announcement={announcement} />}
        <main id="main" className="flex-1">{children}</main>
        <footer data-print-hide className="mt-16 bg-[#15110e] pb-[calc(84px+env(safe-area-inset-bottom))] text-[#f8f1e4] md:pb-0">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 py-7">
              <div>
                <p className="text-sm font-extrabold text-[#f8f1e4]">مجتمع نان تارت کاشمر</p>
                <p className="mt-1 text-xs leading-6 text-[#cfc2b2]">نان تازهٔ تنور سنگی از سال ۱۳۸۹ · هر روز ۶:۰۰ تا ۲۲:۰۰</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/products" className="inline-flex min-h-11 items-center justify-center rounded-full bg-tart-red px-5 text-xs font-bold text-white transition-colors hover:bg-tart-red-dark">
                  سفارش نان امروز
                </Link>
                <a href="tel:+985155253510" className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-5 text-xs font-bold text-[#f8f1e4] transition-colors hover:border-white/50 hover:bg-white/5">
                  ۰۵۱-۵۵۲۵۳۵۱۰
                </a>
              </div>
            </div>

            <div className="grid gap-8 py-8 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <h2 className="mb-3 text-xs font-bold text-[#e3b36f]">مجتمع</h2>
                <ul className="space-y-0.5 text-sm text-[#cfc2b2]">
                  <li><Link href="/about" className="inline-flex min-h-10 items-center transition-colors hover:text-white">مجتمع نان تارت</Link></li>
                  <li><Link href="/about-founder" className="inline-flex min-h-10 items-center transition-colors hover:text-white">محمد یحیی‌پور</Link></li>
                  <li><Link href="/honors" className="inline-flex min-h-10 items-center transition-colors hover:text-white">افتخارات و فعالیت صنفی</Link></li>
                  <li><Link href="/schedule" className="inline-flex min-h-10 items-center transition-colors hover:text-white">برنامهٔ پخت روزانه</Link></li>
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xs font-bold text-[#e3b36f]">دسترسی سریع</h2>
                <ul className="space-y-0.5 text-sm text-[#cfc2b2]">
                  <li><Link href="/products" className="inline-flex min-h-10 items-center transition-colors hover:text-white">نان‌های تارت</Link></li>
                  <li><Link href="/track" className="inline-flex min-h-10 items-center transition-colors hover:text-white">پیگیری سفارش</Link></li>
                  <li><Link href="/b2b" className="inline-flex min-h-10 items-center transition-colors hover:text-white">فروش عمده و نانوایی‌های کاشمر</Link></li>
                  <li><Link href="/faq" className="inline-flex min-h-10 items-center transition-colors hover:text-white">پرسش‌های متداول</Link></li>
                  <li><Link href="/testimonials" className="inline-flex min-h-10 items-center transition-colors hover:text-white">بازخورد مشتریان</Link></li>
                  <li><Link href="/blog" className="inline-flex min-h-10 items-center transition-colors hover:text-white">مجلهٔ نان تارت</Link></li>
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xs font-bold text-[#e3b36f]">اطلاعات و قوانین</h2>
                <ul className="space-y-0.5 text-sm text-[#cfc2b2]">
                  <li><Link href="/info" className="inline-flex min-h-10 items-center transition-colors hover:text-white">همهٔ اطلاعات</Link></li>
                  <li><Link href="/shipping" className="inline-flex min-h-10 items-center transition-colors hover:text-white">ارسال و بازگشت</Link></li>
                  <li><Link href="/privacy" className="inline-flex min-h-10 items-center transition-colors hover:text-white">حریم خصوصی</Link></li>
                  <li><Link href="/terms" className="inline-flex min-h-10 items-center transition-colors hover:text-white">قوانین استفاده و خرید</Link></li>
                  <li><Link href="/contact" className="inline-flex min-h-10 items-center transition-colors hover:text-white">تماس با ما</Link></li>
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xs font-bold text-[#e3b36f]">تماس با ما</h2>
                <ul className="space-y-1 text-sm text-[#cfc2b2]">
                  <li><a href="tel:+985155253510" className="inline-flex min-h-10 items-center font-semibold text-[#e3b36f]">۰۵۱-۵۵۲۵۳۵۱۰</a></li>
                  <li className="leading-7">کاشمر، بلوار سید مرتضی، انتهای میلان، سازمان تعاون روستایی</li>
                  <li>هر روز، از ۶:۰۰ تا ۲۲:۰۰</li>
                  <li className="flex flex-wrap gap-4 pt-1">
                    <a href="https://instagram.com/nantart" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center transition-colors hover:text-white">اینستاگرام</a>
                    <a href="https://t.me/nantart" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center transition-colors hover:text-white">تلگرام</a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-4 text-xs text-[#cfc2b2]">
              <span>© {jalaliYear} مجتمع نان تارت، کاشمر</span>
              <span>طراحی شده توسط <a href="https://128y.ir" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center font-semibold transition-colors hover:text-white">۱۲۸Y</a></span>
              <a href="#main" className="inline-flex min-h-10 items-center transition-colors hover:text-white">بازگشت به بالا ↑</a>
            </div>
          </div>
        </footer>
        <StoreCartBar />
        <StoreBottomNav isSignedIn={Boolean(session)} />
      </div>
    </CartProvider>
  );
}
