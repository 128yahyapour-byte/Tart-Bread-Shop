import Link from "next/link";

export const metadata = { title: "صفحه پیدا نشد" };

export default function NotFound() {
  return (
    <main className="grid min-h-[70vh] place-items-center px-6 text-center">
      <div>
        <p className="font-latin text-6xl font-bold text-tart-red">404</p>
        <h1 className="mt-4 text-2xl font-extrabold">این صفحه در تنور گم شد!</h1>
        <p className="mt-3 text-sm leading-8 text-tart-muted">
          نشانی را اشتباه وارد کرده‌اید یا صفحه جابه‌جا شده است.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
            صفحهٔ اصلی
          </Link>
          <Link href="/products" className="rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold transition hover:border-tart-red/40">
            نان‌های تارت
          </Link>
        </div>
      </div>
    </main>
  );
}
