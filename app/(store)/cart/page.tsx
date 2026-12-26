import Link from "next/link";
import CartView from "@/components/cart/CartView";

export const metadata = { title: "سبد خرید", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-36 pt-8 sm:px-5 lg:pb-12 lg:pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">مرحلهٔ ۱ از ۲</p>
          <h1 className="mt-1 text-[clamp(1.7rem,4.2vw,2.1rem)] font-extrabold leading-[1.4]">سبد خرید</h1>
        </div>
        <Link
          href="/products"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-tart-line bg-tart-surface px-4 text-xs font-bold text-tart-ink transition-colors hover:border-tart-accent/40 hover:text-tart-red-dark"
        >
          افزودن نان بیشتر
          <span aria-hidden="true">←</span>
        </Link>
      </div>
      <CartView />
    </div>
  );
}
