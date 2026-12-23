import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownContent from "@/components/content/MarkdownContent";
import HonorsGallery, { type GalleryItem } from "@/components/content/HonorsGallery";
import { getStaticPageRecordCached } from "@/lib/static-pages";
import { SITE_ORIGIN, cleanBrandTitle, safeJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getStaticPageRecordCached("honors");
  if (!page) return { title: "افتخارات نان تارت" };
  return {
    title: cleanBrandTitle(page.meta_title || page.title),
    description: page.meta_description || page.description || undefined,
    alternates: { canonical: "/honors" }
  };
}

const gallery: GalleryItem[] = [
  {
    src: "/content/award-ceremony-keraman-1280.webp",
    srcSet: "/content/award-ceremony-keraman-640.webp 640w, /content/award-ceremony-keraman-1280.webp 1280w",
    sizes: "(min-width: 1280px) 760px, 96vw",
    alt: "گروهی از نانوایان کاشمر در آیین اختتامیه چهارمین جشنواره ملی نان کرمان",
    caption: "آیین اختتامیه",
    detail: "چهارمین جشنوارهٔ ملی نان کرمان · قاب ۱",
    width: 1280,
    height: 643,
    kind: "ceremony"
  },
  {
    src: "/content/award-moment-keraman-900.webp",
    srcSet: "/content/award-moment-keraman-480.webp 480w, /content/award-moment-keraman-900.webp 900w, /content/award-moment-keraman.jpg 1280w",
    sizes: "(min-width: 1280px) 520px, 96vw",
    alt: "محمد یحیی‌پور در حال دریافت لوح مقام نخست چهارمین جشنواره ملی نان کرمان",
    caption: "لحظهٔ دریافت لوح",
    detail: "مقام نخست · برش بدون واترمارک · قاب ۲",
    width: 1280,
    height: 1279,
    kind: "award"
  }
];

const festivalTimeline: [string, string, string][] = [
  ["دورهٔ چهارم", "آیین اختتامیه چهارمین جشنوارهٔ ملی نان کرمان؛ مقام نخست برای نانوایان کاشمر.", "کرمان · سال دوره پس از تأیید مجتمع"],
  ["دورهٔ پیشین", "مقام نخست دورهٔ پیشین جشنوارهٔ ملی نان کرمان؛ آغاز دو دورهٔ پیاپی.", "سال دوره پس از تأیید مجتمع · مقام نخست"]
];

export default async function HonorsPage() {
  const page = await getStaticPageRecordCached("honors");
  if (!page) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Bakery",
        "@id": `${SITE_ORIGIN}/#bakery`,
        name: "مجتمع نان تارت",
        award: ["مقام نخست جشنواره ملی نان کرمان", "مقام نخست جشنواره ملی نان کرمان"]
      },
      {
        "@type": "Event",
        "@id": `${SITE_ORIGIN}/honors#event`,
        name: "چهارمین جشنواره ملی نان کرمان",
        startDate: "2025",
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: { "@type": "Place", name: "کرمان", address: { "@type": "PostalAddress", addressLocality: "کرمان", addressCountry: "IR" } },
        organizer: { "@id": `${SITE_ORIGIN}/#bakery` },
        description: "آیین اختتامیه چهارمین جشنواره ملی نان کرمان؛ مقام نخست نانوایان کاشمر."
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "افتخارات", item: `${SITE_ORIGIN}/honors` }
        ]
      }
    ]
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <section className="border-b border-tart-charcoal/6 bg-gradient-to-b from-tart-wheat/70 to-tart-cream px-5 py-12 md:py-16">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
            <Link href="/" className="hover:text-tart-red-dark">خانه</Link><span className="mx-2">/</span>
            <span>افتخارات و فعالیت صنفی</span>
          </nav>
          <p className="text-sm font-bold text-tart-red-dark">افتخار برای یک شهر</p>
          <h1 className="mt-2 max-w-3xl text-4xl font-extrabold leading-[1.4] md:text-5xl">از کاشمر، تا سکوی ملی.</h1>
          <p className="mt-5 max-w-3xl text-[15px] leading-8 text-[#3d3d3d]">
            مجتمع نان تارت در دو دورهٔ پیاپی جشنوارهٔ ملی نان کرمان مقام نخست را کسب کرده است. در کنار این افتخار، فعالیت صنفی محمد یحیی‌پور به‌عنوان رئیس اتحادیهٔ نانوایان شهرستان کاشمر از سال ۱۴۰۲ ادامه دارد.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-start gap-10 px-5 py-12 md:grid-cols-[260px_1fr] md:py-16">
        <figure className="mx-auto w-full max-w-[260px] rounded-3xl border border-tart-gold/25 bg-white p-5 text-center shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <svg viewBox="0 0 240 260" aria-hidden="true" className="mx-auto h-auto w-full max-w-[190px]">
            <defs>
              <linearGradient id="honorGold" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#f8dc9c" />
                <stop offset=".55" stopColor="#d59a45" />
                <stop offset="1" stopColor="#a3672c" />
              </linearGradient>
            </defs>
            <ellipse cx="120" cy="240" rx="72" ry="10" fill="#8b5a2b" opacity=".14" />
            <path d="M76 180h88l-13 30-31-12-31 12-13-30Z" fill="#d92626" />
            <path d="M120 198v26" stroke="#a81b1b" strokeWidth="4" strokeLinecap="round" />
            <path d="M66 34h108v58c0 40-24 70-54 70s-54-30-54-70V34Z" fill="url(#honorGold)" />
            <path d="M66 46H40c0 34 12 52 30 56M174 46h26c0 34-12 52-30 56" fill="none" stroke="#b97e3a" strokeWidth="7" strokeLinecap="round" />
            <rect x="108" y="158" width="24" height="22" fill="#b97e3a" />
            <rect x="82" y="176" width="76" height="14" rx="4" fill="#8b5a2b" />
            <path d="m120 56 10 20 22 3-16 15 4 22-20-11-20 11 4-22-16-15 22-3 10-20Z" fill="#fff7e2" stroke="#b97e3a" strokeWidth="3" strokeLinejoin="round" />
          </svg>
          <figcaption className="mt-3 text-xs font-bold text-tart-brown">مقام نخست · دو دورهٔ پیاپی</figcaption>
        </figure>
        <div>
          <MarkdownContent content={page.content} />
          <p className="mt-5 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-xs leading-7 text-tart-brown">
            تصویر لوح، گواهی رسمی و عنوان رشتهٔ داوری باید با اجازهٔ مجتمع منتشر شود؛ از ساختن گواهی یا تاریخ‌گذاری حدسی استفاده نمی‌کنیم.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-12" aria-labelledby="gallery-title">
        <div className="mb-5">
          <p className="text-sm font-bold text-tart-red-dark">آرشیو تصویری</p>
          <h2 id="gallery-title" className="mt-1 text-2xl font-extrabold">قاب‌های جشنواره.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">دو قاب از آیین اختتامیه چهارمین جشنوارهٔ ملی نان کرمان؛ برش‌های تمیز و بدون واترمارک. برای دیدن بزرگ‌تر، روی هر قاب بزنید.</p>
        </div>
        <HonorsGallery items={gallery} />
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16" aria-labelledby="honor-timeline-title">
        <div className="grid gap-8 md:grid-cols-[280px_1fr]">
          <div>
            <p className="text-sm font-bold text-tart-red-dark">مسیر جشنواره</p>
            <h2 id="honor-timeline-title" className="mt-1 text-2xl font-extrabold">از دورهٔ چهارم، تا امروز.</h2>
            <p className="mt-2 text-sm leading-7 text-tart-muted">سال‌های رسمی هر دوره پس از دریافت مدارک از مجتمع جای‌گذاری می‌شوند.</p>
          </div>
          <ol className="space-y-4 border-r-2 border-tart-charcoal/10 pr-5">
            {festivalTimeline.map(([period, line, detail]) => (
              <li key={period} className="relative rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
                <span aria-hidden className="absolute -right-[29px] top-6 h-3 w-3 rounded-full border-2 border-tart-cream bg-tart-red" />
                <p className="font-nums text-sm font-extrabold text-tart-red-dark">{period}</p>
                <h3 className="mt-1 text-base font-extrabold leading-8">{line}</h3>
                <p className="mt-1 text-xs text-tart-muted">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="rounded-[2rem] bg-tart-red px-6 py-10 text-center text-white md:px-12">
          <p className="text-xs font-bold text-white/85">برای حضور در رویدادها</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">برای حضور در رویدادها یا گفت‌وگو با اتحادیه.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-8 text-white/90">
            راه ارتباطی رسمی را در صفحهٔ تماس ببینید؛ پرسش‌های پرتکرار هم در بخش پرسش‌های متداول پاسخ داده شده‌اند.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/contact" className="rounded-full bg-white px-6 py-3 text-sm font-bold text-tart-red-dark">تماس با ما</Link>
            <Link href="/about" className="rounded-full border border-white/40 px-6 py-3 text-sm font-bold text-white">آشنایی با مجتمع</Link>
            <Link href="/blog" className="rounded-full border border-white/40 px-6 py-3 text-sm font-bold text-white">خواندنی‌های تارت</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
