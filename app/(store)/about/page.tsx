import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownContent from "@/components/content/MarkdownContent";
import { getStaticPageRecordCached } from "@/lib/static-pages";
import { SITE_ORIGIN, cleanBrandTitle, safeJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getStaticPageRecordCached("about");
  if (!page) return { title: "مجتمع نان تارت" };
  return {
    title: cleanBrandTitle(page.meta_title || page.title),
    description: page.meta_description || page.description || undefined,
    alternates: { canonical: "/about" }
  };
}

const facts: [string, string][] = [
  ["سال تأسیس", "۱۳۸۹"],
  ["شهر", "کاشمر"],
  ["نشانی", "بلوار سید مرتضی، انتهای میلان"],
  ["تلفن", "۰۵۱-۵۵۲۵۳۵۱۰"],
  ["ساعات کاری", "هر روز ۶:۰۰ تا ۲۲:۰۰"],
  ["مجوز", "بهداشت، علوم پزشکی"],
  ["آزمایشگاه", "کنترل کیفیت و بهداشت"],
  ["اشتغال مستقیم", "۱۵ نفر"],
  ["افتخار", "دو دوره مقام نخست ملی"]
];

const processSteps: [string, string, string][] = [
  ["۱", "انتخاب و آماده‌سازی مواد اولیه", "آرد و مواد اولیهٔ تأییدشده بر اساس نیاز روز و برنامهٔ پخت."],
  ["۲", "تولید و پخت", "پخت در تنور و خطوط تولید، با رعایت بهداشت محیط و ابزار."],
  ["۳", "کنترل کیفیت و بهداشت", "بررسی نمونه‌ها در آزمایشگاه مجهز و ثبت نتایج."],
  ["۴", "عرضه و تحویل", "رسیدن نان تازه به سفرهٔ خانواده‌های کاشمر؛ حضوری یا با پیک."]
];

export default async function AboutPage() {
  const page = await getStaticPageRecordCached("about");
  if (!page) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Bakery", "LocalBusiness"],
        "@id": `${SITE_ORIGIN}/#bakery`,
        name: "مجتمع نان تارت",
        url: `${SITE_ORIGIN}/about`,
        telephone: "+985155253510",
        foundingDate: "1389",
        address: {
          "@type": "PostalAddress",
          streetAddress: "بلوار سید مرتضی، انتهای میلان، سازمان تعاون روستایی",
          addressLocality: "کاشمر",
          addressRegion: "خراسان رضوی",
          addressCountry: "IR"
        },
        openingHours: "Mo-Su 06:00-22:00",
        areaServed: { "@type": "City", name: "کاشمر" },
        employee: { "@type": "QuantitativeValue", value: 15, unitText: "نفر" },
        description: "نخستین واحد تولیدی نان شهرستان کاشمر با مجوزهای بهداشتی دانشگاه علوم پزشکی و آزمایشگاه کنترل کیفیت."
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "مجتمع نان تارت", item: `${SITE_ORIGIN}/about` }
        ]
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
            <span>مجتمع نان تارت</span>
          </nav>
          <p className="text-sm font-bold text-tart-red-dark">پشت هر قرص نان</p>
          <h1 className="mt-2 max-w-3xl text-4xl font-extrabold leading-[1.4] md:text-5xl">یک مجتمع؛ یک تعهدِ روزانه.</h1>
          <p className="mt-5 max-w-3xl text-[15px] leading-8 text-[#3d3d3d]">
            مجتمع نان تارت در سال ۱۳۸۹ با هدف کارآفرینی، اشتغال پایدار و تأمین نان سالم و باکیفیت تأسیس شد. این مجتمع نخستین واحد تولیدی شهرستان کاشمر است که با مجوزهای بهداشتی دانشگاه علوم پزشکی فعالیت می‌کند.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1fr_340px] md:py-16">
        <div>
          <MarkdownContent content={page.content} />
        </div>
        <aside className="space-y-5">
          <div className="rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="text-lg font-extrabold">مشخصات مجتمع</h2>
            <ul className="mt-4 divide-y divide-tart-charcoal/8 text-sm">
              {facts.map(([label, value]) => (
                <li key={label} className="flex items-start justify-between gap-3 py-2.5">
                  <span className="text-tart-muted">{label}</span>
                  <strong className="text-left">{value}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-xs leading-7 text-tart-brown">
            شمارهٔ پروانه و تاریخ اعتبار مجوزها، و تصاویر فضای تولید پس از دریافت مدارک در این صفحه قرار می‌گیرند.
          </div>
          <div className="rounded-3xl bg-tart-charcoal p-6 text-[#efe6d8]">
            <h2 className="text-lg font-extrabold text-white">افتخارات مجتمع را ببینید.</h2>
            <p className="mt-2 text-sm leading-7 text-[#cabfb0]">دو مقام نخست جشنوارهٔ ملی نان کرمان و فعالیت اتحادیهٔ نانوایان.</p>
            <Link href="/honors" className="mt-4 inline-flex rounded-full bg-tart-red px-5 py-2.5 text-sm font-bold text-white transition hover:bg-tart-red-dark">
              افتخارات و فعالیت صنفی ←
            </Link>
          </div>
        </aside>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16" aria-labelledby="bakery-process-title">
        <h2 id="bakery-process-title" className="text-2xl font-extrabold">مسیر تولید، در چهار گام</h2>
        <p className="mt-3 max-w-2xl text-sm leading-8 text-tart-muted">این گام‌ها روایت عمومی فرایند است؛ شرح فنی دقیق مراحل، تجهیزات و شاخص‌های کنترل کیفیت باید از سوی مجتمع تأیید شود.</p>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {processSteps.map(([number, title, body]) => (
            <article key={number} className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-tart-red/10 font-nums text-lg font-extrabold text-tart-red-dark">{number}</span>
              <h3 className="mt-4 text-base font-extrabold">{title}</h3>
              <p className="mt-2 text-sm leading-7 text-tart-muted">{body}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl border-r-4 border-tart-red bg-white p-6">
          <p className="text-sm font-bold leading-8">
            نان‌های امروز را ببینید و سفارش‌تان را ثبت کنید.
            <span className="block text-xs font-normal text-tart-muted">پخت روزانه، ظرفیت هر بازهٔ تحویل و شناسهٔ بهداشتی هر محصول در فروشگاه آمده است.</span>
          </p>
          <Link href="/products" className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">دیدن نان‌های تارت ←</Link>
        </div>
      </section>
    </div>
  );
}
