import Link from "next/link";
import { CartProvider } from "@/components/cart/CartProvider";
import CartBadge from "@/components/cart/CartBadge";

const navItems = [
  { href: "/", label: "خانه" },
  { href: "/products", label: "نان‌ها" },
  { href: "/about", label: "مجتمع" },
  { href: "/about-founder", label: "بنیان‌گذار" },
  { href: "/honors", label: "افتخارات" },
  { href: "/blog", label: "مجله" },
  { href: "/faq", label: "پرسش‌ها" },
  { href: "/contact", label: "تماس" }
];

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <div className="flex min-h-screen flex-col">
      <a href="#main" className="fixed -top-16 z-50 bg-tart-red px-5 py-2.5 font-bold text-white focus:top-0">
        رفتن به محتوای اصلی
      </a>
      <header className="sticky top-0 z-40 border-b border-tart-charcoal/5 bg-tart-cream/80 backdrop-blur-lg">
        <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="flex items-center gap-3" aria-label="مجتمع نان تارت، صفحه اصلی">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-tart-red font-latin text-[13px] font-bold leading-tight text-white">
              TART
            </span>
            <span className="leading-tight">
              <strong className="block text-[15px] font-extrabold">مجتمع نان تارت</strong>
              <small className="font-latin text-[10px] tracking-[0.2em] text-tart-muted">TART BREAD</small>
            </span>
          </Link>
          <nav aria-label="ناوبری اصلی" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full px-4 py-2 text-sm font-semibold text-tart-charcoal transition hover:bg-tart-red/8 hover:text-tart-red-dark"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <a
              href="tel:+985155253510"
              className="hidden rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red md:inline-flex"
            >
              ۰۵۱-۵۵۲۵۳۵۱۰
            </a>
            <Link href="/account" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red">
              حساب من
            </Link>
            <Link href="/cart" className="flex items-center gap-2 rounded-full bg-tart-red px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark">
              سبد خرید
              <CartBadge />
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="mt-16 bg-tart-charcoal pb-8 pt-14 text-[#efe6d8]">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 md:grid-cols-4">
          <div>
            <strong className="text-white">مجتمع نان تارت</strong>
            <p className="mt-3 max-w-xs text-sm leading-8 text-[#cabfb0]">
              ما نام کاشمر را با نان کاشمر پرآوازه می‌کنیم. پخت با عشق از سال ۱۳۸۹؛ نخستین واحد تولیدی
              کاشمر با مجوز بهداشتی دانشگاه علوم پزشکی و آزمایشگاه کنترل کیفیت.
            </p>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-extrabold text-white">تماس</h2>
            <ul className="space-y-2 text-sm text-[#cabfb0]">
              <li>
                <a href="tel:+985155253510" className="font-bold text-[#f2b0b0]">۰۵۱-۵۵۲۵۳۵۱۰</a>
              </li>
              <li>کاشمر، بلوار سید مرتضی، انتهای میلان، سازمان تعاون روستایی</li>
              <li>هر روز، از ۶:۰۰ تا ۲۲:۰۰</li>
            </ul>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-extrabold text-white">مجوزها و افتخارات</h2>
            <ul className="space-y-2 text-sm text-[#cabfb0]">
              <li>مقام نخست دو دورهٔ پیاپی جشنوارهٔ ملی نان کرمان</li>
              <li>آزمایشگاه کنترل کیفیت و بهداشت</li>
              <li>۱۵ اشتغال مستقیم در کاشمر</li>
              <li className="font-latin text-xs tracking-[0.18em] text-[#a99e90]">TART BREAD · KASHMAR</li>
            </ul>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-extrabold text-white">راهنما و تجربه‌ها</h2>
            <ul className="space-y-2 text-sm text-[#cabfb0]">
              <li><Link href="/faq" className="hover:text-white">پرسش‌های متداول</Link></li>
              <li><Link href="/testimonials" className="hover:text-white">بازخورد مشتریان</Link></li>
              <li><Link href="/blog" className="hover:text-white">مجلهٔ نان تارت</Link></li>
              <li><Link href="/contact" className="hover:text-white">تماس با مجتمع</Link></li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 pt-5 text-xs text-[#a99e90]">
          <span>© ۱۴۰۴ مجتمع نان تارت · کاشمر</span>
          <span>طراحی با ❤ در کاشمر</span>
        </div>
      </footer>
      </div>
    </CartProvider>
  );
}
