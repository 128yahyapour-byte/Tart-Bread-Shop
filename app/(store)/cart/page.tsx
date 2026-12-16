import CartView from "@/components/cart/CartView";

export const metadata = { title: "سبد خرید | نان تارت کاشمر", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="text-xs font-bold text-tart-red-dark">انتخاب‌های شما</p>
      <h1 className="mb-7 mt-1 text-3xl font-extrabold">سبد خرید</h1>
      <CartView />
    </div>
  );
}
