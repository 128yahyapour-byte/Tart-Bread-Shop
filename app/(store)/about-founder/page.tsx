import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownContent from "@/components/content/MarkdownContent";
import { getStaticPageRecordCached } from "@/lib/static-pages";
import { SITE_ORIGIN, cleanBrandTitle, safeJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getStaticPageRecordCached("about-founder");
  if (!page) return { title: "محمد یحیی‌پور" };
  return {
    title: cleanBrandTitle(page.meta_title || page.title),
    description: page.meta_description || page.description || undefined,
    alternates: { canonical: "/about-founder" },
    openGraph: {
      type: "profile",
      title: "محمد یحیی‌پور | کارآفرین و رئیس اتحادیه نانوایان کاشمر",
      description: "مسیر کارآفرینی، تأسیس مجتمع نان تارت و فعالیت صنفی نانوایان کاشمر.",
      images: [{ url: "/content/founder-mohammad-yahyapour-900.webp", alt: "پرترهٔ محمد یحیی‌پور" }]
    }
  };
}

const timeline: [string, string, string][] = [
  ["۱۳۶۲", "تولد محمد یحیی‌پور.", "سرآغاز روایت"],
  ["۱۳۸۹", "تأسیس مجتمع نان تارت با هدف کارآفرینی، اشتغال پایدار و تأمین نان سالم.", "کاشمر · کارآفرینی"],
  ["۱۳۹۴", "آغاز فعالیت صنفی به‌طور رسمی.", "آغاز فعالیت رسمی صنفی"],
  ["۱۴۰۲", "انتخاب به‌عنوان رئیس اتحادیهٔ نانوایان شهرستان کاشمر.", "اتحادیهٔ نانوایان شهرستان کاشمر"],
  ["دو دورهٔ پیاپی", "مقام نخست جشنوارهٔ ملی نان کرمان.", "جشنوارهٔ ملی نان کرمان"]
];

export default async function FounderPage() {
  const page = await getStaticPageRecordCached("about-founder");
  if (!page) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${SITE_ORIGIN}/#founder`,
        name: "محمد یحیی‌پور",
        jobTitle: "کارآفرین، بنیان‌گذار مجتمع نان تارت و رئیس اتحادیه نانوایان شهرستان کاشمر",
        birthDate: "1983",
        image: `${SITE_ORIGIN}/content/founder-mohammad-yahyapour.jpg`,
        worksFor: { "@id": `${SITE_ORIGIN}/#bakery` },
        description: "کارآفرین حوزهٔ نان؛ متولد ۱۳۶۲، آغاز فعالیت صنفی در سال ۱۳۹۴ و رئیس اتحادیه نانوایان کاشمر از سال ۱۴۰۲."
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "محمد یحیی‌پور", item: `${SITE_ORIGIN}/about-founder` }
        ]
      }
    ]
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <section className="border-b border-tart-charcoal/6 bg-gradient-to-b from-tart-wheat/70 to-tart-cream px-5 py-12 md:py-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[1fr_380px]">
          <div>
            <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
              <Link href="/" className="hover:text-tart-red-dark">خانه</Link><span className="mx-2">/</span>
              <span>محمد یحیی‌پور</span>
            </nav>
            <p className="text-sm font-bold text-tart-red-dark">آدم‌های پشت نان</p>
            <h1 className="mt-2 text-4xl font-extrabold leading-[1.4] md:text-5xl">محمد یحیی‌پور؛ از یک باور تا نانِ یک شهر.</h1>
            <p className="mt-5 text-[15px] leading-8 text-[#3d3d3d]">
              کارآفرین، بنیان‌گذار مجتمع نان تارت و رئیس اتحادیهٔ نانوایان شهرستان کاشمر. این صفحه به مسیر حرفه‌ای او، انگیزهٔ تأسیس مجتمع و مسئولیت صنفی‌اش می‌پردازد.
            </p>
            <blockquote className="mt-6 border-r-4 border-tart-red pr-4 text-lg font-bold leading-9 text-tart-brown">«نان خوب، بخشی از هویت هر شهر است.»</blockquote>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/about" className="inline-flex rounded-full bg-tart-red px-6 py-3 font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark">آشنایی با مجتمع تارت</Link>
              <Link href="/contact" className="inline-flex rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 font-bold transition hover:border-tart-red/40">ارتباط با تارت</Link>
            </div>
          </div>
          <figure className="relative overflow-hidden rounded-[2rem] bg-tart-wheat shadow-[0_24px_60px_rgba(139,90,43,.16)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/content/founder-mohammad-yahyapour-900.webp"
              srcSet="/content/founder-mohammad-yahyapour-480.webp 480w, /content/founder-mohammad-yahyapour-900.webp 900w, /content/founder-mohammad-yahyapour.jpg 1254w"
              sizes="(min-width: 960px) 380px, 90vw"
              alt="پرترهٔ محمد یحیی‌پور، بنیان‌گذار مجتمع نان تارت و رئیس اتحادیهٔ نانوایان کاشمر"
              width={1254}
              height={1254}
              className="aspect-square w-full object-cover"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-tart-charcoal/85 to-transparent p-4 text-xs font-bold text-white">
              محمد یحیی‌پور
              <span className="block text-[11px] font-normal text-[#e8dccb]">بنیان‌گذار مجتمع نان تارت · کاشمر</span>
            </figcaption>
            <span className="absolute left-4 top-4 rounded-full bg-white/90 px-4 py-2 text-center text-[11px] font-bold text-tart-brown shadow-soft">
              <small className="block text-[9px] font-normal text-tart-muted">متولد</small>
              <strong className="font-nums text-base">۱۳۶۲</strong>
            </span>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <div className="mx-auto max-w-3xl">
          <MarkdownContent content={page.content} />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-tart-red-dark">سکوی ملی</p>
            <h2 className="mt-1 text-2xl font-extrabold">لحظهٔ دریافت لوح</h2>
            <p className="mt-2 text-sm leading-7 text-tart-muted">آیین اختتامیه چهارمین جشنواره ملی نان کرمان؛ جایی که تلاش نانوایان کاشمر دیده شد.</p>
          </div>
          <Link href="/honors" className="text-sm font-bold text-tart-red-dark">افتخارات تارت ←</Link>
        </div>
        <figure className="overflow-hidden rounded-3xl bg-tart-wheat">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/content/award-moment-keraman-900.webp"
            srcSet="/content/award-moment-keraman-480.webp 480w, /content/award-moment-keraman-900.webp 900w, /content/award-moment-keraman.jpg 1280w"
            sizes="(min-width: 1280px) 1152px, 96vw"
            alt="محمد یحیی‌پور در حال دریافت لوح مقام نخست چهارمین جشنواره ملی نان کرمان"
            width={1280}
            height={1279}
            loading="lazy"
            className="max-h-[560px] w-full object-cover"
          />
          <figcaption className="flex flex-wrap justify-between gap-2 bg-white px-4 py-3 text-xs text-tart-muted">
            <span>دریافت لوح مقام نخست · جشنوارهٔ ملی نان کرمان</span>
            <span>آرشیو مجتمع</span>
          </figcaption>
        </figure>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="grid gap-10 md:grid-cols-[280px_1fr]">
          <div className="md:sticky md:top-24 md:self-start">
            <p className="text-sm font-bold text-tart-red-dark">گاه‌شمار یک مسیر</p>
            <h2 className="mt-1 text-2xl font-extrabold">ایستگاه‌های کوتاه.</h2>
            <p className="mt-2 text-sm leading-7 text-tart-muted">فقط از اطلاعات ارائه‌شده؛ رویدادهای بیشتر پس از جمع‌آوری مستندات افزوده می‌شوند.</p>
          </div>
          <ol className="space-y-4 border-r-2 border-tart-charcoal/10 pr-5">
            {timeline.map(([year, line, detail]) => (
              <li key={year} className="relative rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
                <span aria-hidden className="absolute -right-[29px] top-6 h-3 w-3 rounded-full border-2 border-tart-cream bg-tart-red" />
                <p className="font-nums text-sm font-extrabold text-tart-red-dark">{year}</p>
                <h3 className="mt-1 text-base font-extrabold leading-8">{line}</h3>
                <p className="mt-1 text-xs text-tart-muted">{detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="rounded-[2rem] bg-tart-red px-6 py-10 text-center text-white md:px-12">
          <p className="text-xs font-bold text-white/85">از یک باور تا یک شهر</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">داستان مجتمع را هم بخوانید.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-8 text-white/90">
            از تأسیس ۱۳۸۹ تا آزمایشگاه کنترل کیفیت و ۱۵ اشتغال مستقیم؛ یا برای گفت‌وگو با اتحادیه و مجتمع در تماس باشید.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/about" className="rounded-full bg-white px-6 py-3 text-sm font-bold text-tart-red-dark">مجتمع نان تارت</Link>
            <Link href="/contact" className="rounded-full border border-white/40 px-6 py-3 text-sm font-bold text-white">تماس با ما</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
