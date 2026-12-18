import type { Metadata } from "next";
import Link from "next/link";
import { SCHEDULE_DAYS, SCHEDULE_PRODUCTS, tehranWeekdayId } from "@/lib/schedule";
import { SITE_ORIGIN, safeJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "برنامهٔ پخت روزانه",
  description:
    "برنامهٔ پخت روزانهٔ مجتمع نان تارت کاشمر؛ روزهای شنبه تا جمعه، بازه‌های صبح، ظهر و عصر و نان‌هایی که در هر بازه پخته می‌شوند؛ ظرفیت پخت پس از تأیید مجتمع.",
  alternates: { canonical: "/schedule" }
};

export default function SchedulePage() {
  const todayId = tehranWeekdayId();
  const today = SCHEDULE_DAYS.find((day) => day.id === todayId) ?? SCHEDULE_DAYS[0];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "برنامهٔ پخت روزانه", item: `${SITE_ORIGIN}/schedule` }
        ]
      },
      {
        "@type": "WebPage",
        name: "برنامهٔ پخت روزانه مجتمع نان تارت",
        url: `${SITE_ORIGIN}/schedule`,
        inLanguage: "fa-IR",
        isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
        about: { "@id": `${SITE_ORIGIN}/#bakery` },
        description: "روزهای شنبه تا جمعه، بازه‌های صبح، ظهر و عصر و نان‌هایی که در هر بازه پخته می‌شوند؛ ظرفیت پخت پس از تأیید مجتمع."
      }
    ]
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <section className="border-b border-tart-charcoal/6 bg-gradient-to-b from-tart-wheat/60 to-tart-cream px-5 py-12 md:py-16">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
            <Link href="/" className="hover:text-tart-red-dark">خانه</Link><span className="mx-2">/</span>
            <span>برنامهٔ پخت روزانه</span>
          </nav>
          <p className="text-sm font-bold text-tart-red-dark">پخت امروز</p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.4] md:text-5xl">برنامهٔ پخت روزانه.</h1>
          <p className="mt-5 max-w-3xl text-[15px] leading-8 text-[#3d3d3d]">
            چیدمان نان‌ها در روزهای شنبه تا جمعه و بازه‌های صبح، ظهر و عصر؛ ساعات دقیق پخت، تعداد و ظرفیت هر بازه پس از تأیید مجتمع در همین صفحه درج می‌شود. ظرفیت واقعی هر روز هنگام سفارش در صفحهٔ تسویه نمایش داده می‌شود.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1fr_300px] md:py-14">
        <div className="min-w-0">
          <nav aria-label="روزهای هفته" className="flex flex-wrap gap-2">
            {SCHEDULE_DAYS.map((day) => (
              <a
                key={day.id}
                href={`#${day.id}`}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${
                  day.id === todayId
                    ? "border-tart-red bg-tart-red text-white"
                    : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
                }`}
              >
                {day.name}
                {day.id === todayId && <span className="mr-1.5 text-[10px] font-normal">امروز</span>}
              </a>
            ))}
          </nav>
          <p className="mt-3 text-xs leading-6 text-tart-muted">روی هر روز بزنید تا برنامهٔ پخت همان روز را ببینید؛ روز جاری به‌طور خودکار مشخص می‌شود.</p>

          <div className="mt-8 space-y-10">
            {SCHEDULE_DAYS.map((day) => (
              <section key={day.id} id={day.id} aria-labelledby={`day-${day.id}`} className="scroll-mt-28">
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <h2 id={`day-${day.id}`} className="text-2xl font-extrabold">
                    {day.name}
                    {day.id === "shanbe" && " — آغاز هفتهٔ پخت"}
                    {day.id === "panjshanbe" && " — شلوغ‌ترین روزِ تنور"}
                  </h2>
                  {day.id === todayId && <span className="rounded-full bg-tart-red/10 px-3 py-1 text-xs font-bold text-tart-red-dark">امروز</span>}
                </div>
                {day.story && <p className="mb-5 max-w-3xl text-sm leading-8 text-tart-muted">{day.story}</p>}
                <div className="grid gap-4 sm:grid-cols-3">
                  {day.slots.map((slot) => (
                    <article key={`${day.id}-${slot.name}`} className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
                      <div className="flex items-baseline justify-between gap-2 border-b border-tart-charcoal/8 pb-3">
                        <strong className="font-nums text-base text-tart-red-dark">{slot.time || `[ساعت پخت ${slot.name}]`}</strong>
                        <span className="text-xs text-tart-muted">بازهٔ {slot.deliverySlot}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {slot.products.map((productId) => {
                          const product = SCHEDULE_PRODUCTS[productId];
                          if (!product) return null;
                          return (
                            <Link
                              key={productId}
                              href={product.href}
                              className="rounded-full border border-tart-charcoal/10 bg-tart-cream px-3 py-1.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                            >
                              {product.name}
                            </Link>
                          );
                        })}
                        {slot.products.length === 0 && (
                          <span className="text-xs leading-6 text-tart-muted">{slot.note || "در این بازه نانی برای پخت ثبت نشده است."}</span>
                        )}
                      </div>
                      <p className="mt-3 text-[11px] leading-6 text-tart-muted">
                        {slot.capacity ? `ظرفیت: ${slot.capacity}` : "ظرفیت: پس از تأیید مجتمع"}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <p className="mt-8 text-xs leading-6 text-tart-muted">
            ساعات دقیق پخت، تعداد هر نان و ظرفیت هر بازه جاهای خالی نشان‌دار هستند و پس از تأیید نهایی مجتمع نان تارت در همین صفحه درج می‌شوند. برای دیدن شرایط ارسال،{" "}
            <Link href="/shipping" className="font-bold text-tart-red-dark underline underline-offset-4">صفحهٔ ارسال و بازگشت</Link> را ببینید.
          </p>
        </div>

        <aside className="md:sticky md:top-24 md:self-start">
          <div className="rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="text-lg font-extrabold">خلاصهٔ برنامه</h2>
            <ul className="mt-4 divide-y divide-tart-charcoal/8 text-sm">
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="text-tart-muted">روز جاری</span>
                <strong>{today.name}</strong>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="text-tart-muted">بازه‌های پخت</span>
                <strong>صبح · ظهر · عصر</strong>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="text-tart-muted">نان‌های آماده</span>
                <strong>بر اساس موجودی امروز</strong>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="text-tart-muted">دریافت</span>
                <strong>حضوری یا پیک در کاشمر</strong>
              </li>
            </ul>
            <p className="mt-4 text-xs leading-7 text-tart-muted">
              این صفحه راهنمای برنامهٔ پخت است؛ برای دیدن موجودی امروز و سفارش، از میان نان‌های تارت انتخاب کنید و در سبد، روز و بازهٔ دریافت را ببینید.
            </p>
            <Link href="/products" className="mt-4 flex w-full justify-center rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
              دیدن نان‌های تارت
            </Link>
            <Link href="/shipping" className="mt-2 flex w-full justify-center rounded-full border border-tart-charcoal/10 px-5 py-3 text-sm font-bold transition hover:border-tart-red/40">
              شرایط ارسال و بازگشت
            </Link>
          </div>
        </aside>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="rounded-[2rem] bg-tart-red px-6 py-10 text-center text-white md:px-12">
          <p className="text-xs font-bold text-white/85">نان تازه می‌خواهید؟</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">از تنور تا سفره، سفارش آنلاین.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-8 text-white/90">
            نان‌های تارت را در فروشگاه ببینید، در سبد روز و بازهٔ دریافت را انتخاب کنید و سفارش‌تان را ثبت کنید.
          </p>
          <Link href="/products" className="mt-6 inline-flex rounded-full bg-white px-6 py-3 text-sm font-bold text-tart-red-dark">
            دیدن نان‌های تارت ←
          </Link>
        </div>
      </section>
    </div>
  );
}
