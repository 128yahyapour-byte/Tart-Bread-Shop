import Link from "next/link";
import OrderLookupForm from "@/components/cart/OrderLookupForm";
import { getCustomerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیگیری سفارش", robots: { index: false } };

export default async function TrackOrderPage() {
  const session = await getCustomerSession();
  return (
    <div className="mx-auto max-w-md px-5 py-12">
      <p className="text-center text-xs font-bold text-tart-red-dark">پیگیری سفارش</p>
      <h1 className="mt-1 text-center text-2xl font-semibold sm:text-[clamp(1.75rem,4vw,2rem)]">سفارشم کجاست؟</h1>
      <p className="mt-3 text-center text-sm leading-7 text-tart-muted">
        شمارهٔ سفارش را وارد کنید تا وضعیت آماده‌سازی و تحویل را ببینید. این شماره در پیامک تأیید سفارش و در صفحهٔ ثبت سفارش آمده است.
      </p>
      <div className="mt-6 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <OrderLookupForm />
      </div>
      <p className="mt-5 text-center text-xs leading-7 text-tart-muted">
        {session ? (
          <Link href="/account/orders" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">
            دیدن همهٔ سفارش‌های من
          </Link>
        ) : (
          <>
            سفارش‌های خود را یک‌جا ببینید؟{" "}
            <Link href="/login?next=/account/orders" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">
              ورود به حساب
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
