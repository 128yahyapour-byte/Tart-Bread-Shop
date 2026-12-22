import Link from "next/link";
import { contentHubItems } from "@/lib/shop-content";

export const metadata = {
  title: "اطلاعات و آشنایی",
  description: "دربارهٔ مجتمع نان تارت، بنیان‌گذار، افتخارات، برنامهٔ پخت، وبلاگ، پرسش‌های متداول، تماس و شرایط خرید نان تازه در کاشمر.",
  alternates: { canonical: "/info" }
};

export default function InfoHubPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10">
      <p className="text-xs font-bold text-tart-red-dark">اطلاعات و آشنایی</p>
      <h1 className="mt-1 text-3xl font-extrabold">همهٔ صفحه‌های مجتمع نان تارت</h1>
      <p className="mt-3 text-sm leading-8 text-tart-muted">
        دربارهٔ مجتمع، بنیان‌گذار، افتخارات، برنامهٔ پخت، مجله و پرسش‌های متداول؛ برای خرید نان به بخش فروشگاه برگردید.
      </p>

      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        {contentHubItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="block rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.04)] transition hover:border-tart-red/40 hover:shadow-[0_8px_28px_rgba(217,38,38,.12)]"
          >
            <strong className="block text-base font-extrabold">{item.label}</strong>
            <span className="mt-2 block text-xs leading-7 text-tart-muted">{item.description}</span>
          </Link>
        ))}
      </div>

      <Link href="/" className="mt-7 inline-flex min-h-12 items-center rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
        بازگشت به فروشگاه نان
      </Link>
    </div>
  );
}
