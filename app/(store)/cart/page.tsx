import CartView from "@/components/cart/CartView";

export const metadata = { title: "سبد خرید", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="text-xs font-bold text-tart-red-dark">انتخاب‌های شما</p>
      <h1 className="mb-7 mt-1 text-[clamp(1.875rem,4.2vw,2rem)] font-extrabold">سبد خرید</h1>
      <CartView />
    </div>
  );
}
