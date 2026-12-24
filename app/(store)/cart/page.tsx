import CartView from "@/components/cart/CartView";

export const metadata = { title: "سبد خرید", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5">
      <h1 className="mb-7 text-[clamp(1.75rem,4.2vw,2rem)] font-semibold">سبد خرید</h1>
      <CartView />
    </div>
  );
}
