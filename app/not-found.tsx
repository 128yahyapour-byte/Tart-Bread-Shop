import Link from "next/link";
import BrandMark from "@/components/system/BrandMark";

export const metadata = { title: "صفحه پیدا نشد" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-tart-cream">
      <header className="border-b border-tart-charcoal/5">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-5">
          <BrandMark />
          <Link
            href="/products"
            className="inline-flex min-h-12 items-center rounded-full bg-tart-red px-4 py-2.5 text-sm font-bold text-white transition hover:bg-tart-red-dark"
          >
            فروشگاه
          </Link>
        </div>
      </header>
      <main className="grid flex-1 place-items-center px-6 py-14 text-center">
        <div>
          <p className="font-latin text-6xl font-bold text-tart-red" dir="ltr">۴۰۴</p>
          <h1 className="mt-4 text-2xl font-extrabold">این صفحه در تنور گم شد!</h1>
          <p className="mt-3 text-sm leading-8 text-tart-muted">
            نشانی را اشتباه وارد کرده‌اید یا صفحه جابه‌جا شده است.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/" className="inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
              صفحهٔ اصلی
            </Link>
            <Link href="/products" className="inline-flex min-h-12 items-center rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold transition hover:border-tart-red/40">
              نان‌های تارت
            </Link>
            <Link href="/b2b" className="inline-flex min-h-12 items-center rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold transition hover:border-tart-red/40">
              فروش عمده
            </Link>
          </div>
          <p className="mt-8 text-xs leading-7 text-tart-muted">
            برای پیگیری سفارش، کد آن را از{" "}
            <Link href="/account/orders" className="font-bold text-tart-red-dark underline underline-offset-4">
              حساب کاربری
            </Link>{" "}
            یا پیامک تأیید بردارید.
          </p>
        </div>
      </main>
      <footer className="border-t border-tart-charcoal/8 bg-tart-charcoal px-5 py-6 text-center text-xs text-[#cabfb0]">
        مجتمع نان تارت · کاشمر · هر روز از ۶:۰۰ تا ۲۲:۰۰
        <a href="tel:+985155253510" className="mr-3 font-bold text-[#f2b0b0]">۰۵۱-۵۵۲۵۳۵۱۰</a>
      </footer>
    </div>
  );
}
