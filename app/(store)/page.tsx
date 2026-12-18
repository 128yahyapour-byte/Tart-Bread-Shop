import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage, isSupabaseConfigured } from "@/lib/env";
import { formatToman } from "@/lib/money";
import { fallbackFaqs, fallbackTestimonials, type ContentFaq, type ContentTestimonial } from "@/lib/content";
import { safeJsonLd } from "@/lib/seo";
import { breadSrcSet } from "@/lib/images";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  price: number;
  health_id: string | null;
  is_available_today: boolean;
  daily_stock?: number | null;
  daily_stock_used?: number | null;
  daily_stock_date?: string | null;
  min_order_qty?: number | null;
  max_order_qty?: number | null;
  product_images?: { url: string; alt_text: string | null; is_cover: boolean }[];
}

export const dynamic = "force-dynamic";

const trustItems = [
  "شناسهٔ بهداشتی محصولات سنتی",
  "آزمایشگاه کنترل کیفیت",
  "مقام نخست دو دورهٔ پیاپی جشنوارهٔ ملی نان کرمان",
  "۱۵ اشتغال مستقیم در کاشمر",
  "نان با آرد کامل، هدف مشترک مجتمع و اتحادیه"
];

const factories: [string, string][] = [
  ["مجوز دانشگاه علوم پزشکی", "بهداشت تولید و توزیع"],
  ["آزمایشگاه کنترل کیفیت", "کنترل بهداشت و کیفیت"],
  ["مقام نخست دو دورهٔ پیاپی", "جشنوارهٔ ملی نان کرمان"],
  ["۱۵ اشتغال مستقیم", "کار در کنار نان، برای کاشمر"]
];

const orderSteps: [string, string, string][] = [
  ["۱", "نان و تعداد را انتخاب کنید", "دسته‌ها و نان‌های تارت را ببینید و تعداد دلخواه را به سبد اضافه کنید."],
  ["۲", "روش و زمان تحویل را تعیین کنید", "تحویل حضوری از مجتمع یا ارسال با پیک در محدوده‌های فعال کاشمر؛ روز و بازهٔ تحویل را انتخاب کنید."],
  ["۳", "پرداخت و دریافت نان تازه", "پرداخت آنلاین در صورت فعال‌بودن درگاه، کارت‌به‌کارت با رسید یا پرداخت در محل در محدوده‌های مجاز؛ شمارهٔ پیگیری برای شما ساخته می‌شود."]
];

export default async function HomePage() {
  const supabase = getSupabaseAdmin();
  let products: ProductRow[] = [];
  let dbError: string | null = null;
  let testimonials: ContentTestimonial[] = fallbackTestimonials.slice(0, 5);
  let faqs: ContentFaq[] = fallbackFaqs.slice(0, 5);

  if (supabase) {
    const [productResult, testimonialsResult, faqsResult] = await Promise.all([
      supabase
        .from("products")
        .select("id, name, slug, short_description, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, product_images(url, alt_text, is_cover)")
        .eq("is_active", true)
        .order("is_featured", { ascending: false })
        .limit(8),
      supabase
        .from("testimonials")
        .select("id, customer_name, rating, content, created_at")
        .eq("status", "approved")
        .order("is_featured", { ascending: false })
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("faqs")
        .select("id, question, answer, category")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(5)
    ]);
    if (productResult.error) dbError = productResult.error.message;
    else products = (productResult.data ?? []) as ProductRow[];
    if (!testimonialsResult.error && testimonialsResult.data?.length) {
      testimonials = testimonialsResult.data as ContentTestimonial[];
    }
    if (!faqsResult.error && faqsResult.data?.length) {
      faqs = faqsResult.data as ContentFaq[];
    }
  }

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer }
    }))
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }} />

      <section className="relative overflow-hidden px-5 pb-14 pt-12 md:pt-16">
        <div aria-hidden className="pointer-events-none absolute -top-24 right-[-80px] h-96 w-96 rounded-full bg-tart-red/15 blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 left-[-70px] h-80 w-80 rounded-full bg-tart-gold/25 blur-[90px]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-tart-red/20 bg-tart-red/8 px-4 py-2 text-xs font-bold text-tart-red-dark">
              تنها واحد دارای شناسهٔ بهداشتی محصولات سنتی در استان
            </span>
            <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.4] md:text-5xl">
              ما نام کاشمر را با <span className="text-tart-red">نان کاشمر</span> پرآوازه می‌کنیم.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-8 text-[#3d3d3d]">
              مجتمع نان تارت کاشمر؛ از سال ۱۳۸۹ با «پخت با عشق»، نان سالم و تازه با شناسهٔ بهداشتی را با
              مجوز دانشگاه علوم پزشکی و نظارت آزمایشگاه کنترل کیفیت به سفرهٔ شما می‌آورد.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/products" className="rounded-full bg-tart-red px-7 py-3.5 font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark">
                سفارش نان تازه
              </Link>
              <Link href="/about" className="rounded-full border border-tart-charcoal/12 bg-white/60 px-7 py-3.5 font-bold backdrop-blur transition hover:bg-white">
                آشنایی با مجتمع تارت
              </Link>
            </div>
            <p className="mt-4 text-xs leading-7 text-tart-muted">
              ارسال با پیک در کاشمر · تحویل حضوری · سفارش تلفنی:{" "}
              <a href="tel:+985155253510" className="font-extrabold text-tart-brown underline underline-offset-4">۰۵۱-۵۵۲۵۳۵۱۰</a>
            </p>
            <ul className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {factories.map(([title, sub]) => (
                <li key={title} className="rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-xs font-semibold shadow-[0_4px_24px_rgba(26,26,26,.06)] backdrop-blur">
                  <strong className="block">{title}</strong>
                  <span className="text-tart-muted">{sub}</span>
                </li>
              ))}
            </ul>
          </div>
          <figure className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-[#f9ecd8] via-[#eed7b4] to-[#d9b98d] p-6 shadow-[0_24px_60px_rgba(139,90,43,.16)]">
            <div aria-hidden className="absolute inset-0 flex items-end justify-between px-6 pb-16 opacity-60">
              <svg viewBox="0 0 120 400" className="h-[78%] w-24" fill="none" stroke="#8b5a2b" strokeWidth="3" strokeLinecap="round">
                <path d="M40 390c22-70 18-146-4-206" />
                <path d="M40 390c-6-64-30-118-62-152" strokeOpacity=".45" />
                <ellipse cx="48" cy="274" rx="11" ry="6" fill="#8b5a2b" fillOpacity=".45" stroke="none" transform="rotate(-32 48 274)" />
                <ellipse cx="36" cy="224" rx="11" ry="6" fill="#8b5a2b" fillOpacity=".45" stroke="none" transform="rotate(24 36 224)" />
                <ellipse cx="54" cy="174" rx="10" ry="5.5" fill="#8b5a2b" fillOpacity=".45" stroke="none" transform="rotate(-26 54 174)" />
              </svg>
              <svg viewBox="0 0 120 400" className="h-[78%] w-24 rotate-180" fill="none" stroke="#8b5a2b" strokeWidth="3" strokeLinecap="round">
                <path d="M40 390c22-70 18-146-4-206" />
                <path d="M40 390c-6-64-30-118-62-152" strokeOpacity=".45" />
              </svg>
            </div>
            <div className="relative mx-auto grid aspect-square max-w-[360px] place-items-center rounded-[2rem] border border-white/70 bg-white/35 backdrop-blur">
              <svg viewBox="0 0 240 210" aria-hidden="true" className="h-auto w-[78%]">
                <defs>
                  <linearGradient id="heroBread" x1=".2" y1=".1" x2=".8" y2="1">
                    <stop stopColor="#f3d292" />
                    <stop offset=".55" stopColor="#d69a4f" />
                    <stop offset="1" stopColor="#a35c31" />
                  </linearGradient>
                </defs>
                <ellipse cx="120" cy="176" rx="82" ry="12" fill="#6f492d" opacity=".14" />
                <path d="M36 124c6-39 36-68 80-72 45-4 80 22 86 63 5 33-23 57-79 62-55 5-92-15-87-53Z" fill="url(#heroBread)" />
                <path d="m88 88 12-9m33 7 9 11m-68 25 12-9" fill="none" stroke="#8b5a2b" strokeWidth="6" strokeLinecap="round" opacity=".65" />
                <ellipse cx="88" cy="126" rx="4" ry="2.6" fill="#8b5a2b" opacity=".55" />
                <ellipse cx="122" cy="108" rx="4" ry="2.6" fill="#8b5a2b" opacity=".55" transform="rotate(22 122 108)" />
                <ellipse cx="156" cy="132" rx="4" ry="2.6" fill="#8b5a2b" opacity=".55" transform="rotate(-20 156 132)" />
              </svg>
              <span className="absolute right-4 top-4 rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold text-tart-brown shadow-soft">نانِ کاشمر</span>
              <span className="absolute bottom-4 left-4 grid h-16 w-16 place-items-center rounded-full border border-white/80 bg-white/85 p-1.5 shadow-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/content/tart-logo.jpg" alt="" width={64} height={64} className="h-full w-full rounded-full object-contain" />
              </span>
            </div>
            <figcaption className="relative mt-4 flex items-center justify-between text-xs font-bold text-tart-brown">
              <span>نان، ریشهٔ یک شهر</span>
              <span className="font-latin tracking-[0.18em]">Kashmar</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section aria-label="اعتماد و کیفیت مجتمع نان تارت" className="border-y border-tart-charcoal/5 bg-white/55 py-4">
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-6 gap-y-2 px-5 text-xs font-bold text-tart-brown">
          {trustItems.map((item) => (
            <li key={item} className="flex items-center gap-1.5">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-tart-red" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-10 pt-14" aria-labelledby="home-products-title">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">از تنور تا سفره</p>
            <h2 id="home-products-title" className="text-2xl font-extrabold">نانِ امروزِ شما</h2>
            <p className="mt-2 text-sm leading-7 text-tart-muted">نان تنوری، لواش اتوماتیک، تست و باگت؛ محصولی را انتخاب کنید و به سبد خرید اضافه کنید.</p>
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-3 text-sm font-bold text-tart-red-dark">
            <Link href="/schedule" className="hover:underline">برنامهٔ پخت</Link>
            <Link href="/products">همهٔ محصولات ←</Link>
          </div>
        </div>

        {!isSupabaseConfigured() && (
          <p className="mb-6 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
            {missingConfigMessage()}
          </p>
        )}
        {dbError && (
          <p className="mb-6 rounded-2xl border border-dashed border-tart-red/30 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
            خطا در خواندن محصولات: {dbError}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product, index) => {
            const cover = product.product_images?.find((image) => image.is_cover) ?? product.product_images?.[0];
            const gradientId = `home-bread-${index}`;
            const remaining = !product.is_available_today
              ? 0
              : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
            return (
              <article
                key={product.id}
                className="group flex flex-col rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:-translate-y-1.5 hover:shadow-[0_12px_40px_rgba(217,38,38,.18)]"
              >
                <Link href={`/products/${product.slug}`} className="mb-4 block">
                  <div className="mb-3 grid aspect-square place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover.url} srcSet={breadSrcSet(cover.url)} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" alt={cover.alt_text ?? product.name} className="h-full w-full object-contain p-2" loading="lazy" decoding="async" />
                    ) : (
                      <span className="grid h-20 w-20 place-items-center rounded-full bg-white/45">
                        <svg viewBox="0 0 120 96" aria-hidden="true" className="h-14 w-16">
                          <defs>
                            <linearGradient id={gradientId} x1=".2" y1=".1" x2=".8" y2="1">
                              <stop stopColor="#f3d292" />
                              <stop offset=".55" stopColor="#d69a4f" />
                              <stop offset="1" stopColor="#a35c31" />
                            </linearGradient>
                          </defs>
                          <ellipse cx="60" cy="84" rx="38" ry="5" fill="#6f492d" opacity=".12" />
                          <path d="M18 56c3-18 16-31 37-33 21-2 37 10 40 29 2 15-11 26-37 29-25 2-42-7-40-25Z" fill={`url(#${gradientId})`} />
                          <path d="m44 40 5-4m15 3 4 5m-31 12 5-4" fill="none" stroke="#8b5a2b" strokeWidth="3" strokeLinecap="round" opacity=".6" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <h3 className="mt-0 text-lg font-extrabold leading-7 group-hover:text-tart-red">{product.name}</h3>
                  {product.short_description && (
                    <p className="mt-2 line-clamp-2 text-sm leading-7 text-tart-muted">{product.short_description}</p>
                  )}
                </Link>
                <div className="mt-auto">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="text-tart-red-dark">
                      {product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}
                    </span>
                    {product.health_id && (
                      <span className="rounded-full bg-tart-green/10 px-2.5 py-1 text-[10px] text-tart-green">
                        شناسهٔ بهداشتی
                      </span>
                    )}
                  </div>
                  <AddToCartButton
                    productId={product.id}
                    slug={product.slug}
                    name={product.name}
                    price={product.price}
                    image={cover?.url ?? null}
                    minQty={product.min_order_qty ?? 1}
                    maxQty={product.max_order_qty ?? 20}
                    remaining={remaining < 0 ? 99 : remaining}
                    hasPrice={product.price > 0}
                  />
                </div>
              </article>
            );
          })}
          {isSupabaseConfigured() && !dbError && products.length === 0 && (
            <p className="col-span-full rounded-2xl border border-dashed border-tart-charcoal/15 p-8 text-center text-sm text-tart-muted">
              هنوز محصولی منتشر نشده است؛ اولین محصولات را از پنل مدیریت اضافه کنید.
            </p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-10" aria-labelledby="complex-title">
        <div className="grid gap-6 rounded-[2rem] border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.04)] md:grid-cols-[1fr_320px] md:p-10">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">پشت هر قرص نان</p>
            <h2 id="complex-title" className="mt-2 text-2xl font-extrabold md:text-3xl">یک مجتمع؛ یک تعهدِ روزانه.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-8 text-tart-muted">
              تارت نخستین واحد تولیدی شهرستان کاشمر است که با مجوزهای بهداشتی دانشگاه علوم پزشکی، آزمایشگاه مجهز کنترل کیفیت و تمرکز بر بهداشت تولید فعالیت می‌کند. از انتخاب آرد و کنترل کیفیت تا بهداشت محیط و آموزش کارکنان، هر نان تارت حاصل یک مسیر روزانه است.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/about" className="rounded-full bg-tart-red px-5 py-2.5 text-sm font-bold text-white transition hover:bg-tart-red-dark">دیدن مسیر تولید</Link>
              <Link href="/about-founder" className="rounded-full border border-tart-charcoal/10 px-5 py-2.5 text-sm font-bold transition hover:border-tart-red/40">قصهٔ بنیان‌گذار</Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 md:grid-cols-1">
            <div className="rounded-2xl bg-tart-cream p-4 text-center md:text-right">
              <strong className="block font-nums text-2xl font-extrabold text-tart-red-dark">۱۳۸۹</strong>
              <span className="text-xs text-tart-muted">سال تأسیس مجتمع</span>
            </div>
            <div className="rounded-2xl bg-tart-cream p-4 text-center md:text-right">
              <strong className="block font-nums text-2xl font-extrabold text-tart-red-dark">۱۵</strong>
              <span className="text-xs text-tart-muted">نفر اشتغال مستقیم</span>
            </div>
            <div className="rounded-2xl bg-tart-cream p-4 text-center md:text-right">
              <strong className="block text-base font-extrabold text-tart-brown">آزمایشگاه کنترل کیفیت</strong>
              <span className="text-xs text-tart-muted">بهداشت، کنترل و ثبت جزئیات در فرایند تولید</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="founder-teaser-title">
        <div className="grid items-center gap-8 md:grid-cols-[300px_1fr]">
          <figure className="overflow-hidden rounded-[2rem] bg-tart-wheat shadow-[0_16px_50px_rgba(139,90,43,.12)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/content/founder-mohammad-yahyapour-900.webp"
              srcSet="/content/founder-mohammad-yahyapour-480.webp 480w, /content/founder-mohammad-yahyapour-900.webp 900w"
              sizes="(min-width: 960px) 300px, 90vw"
              alt="محمد یحیی‌پور، بنیان‌گذار مجتمع نان تارت و رئیس اتحادیه نانوایان کاشمر"
              width={1254}
              height={1254}
              loading="lazy"
              className="aspect-square w-full object-cover"
            />
            <figcaption className="bg-white px-4 py-3 text-[11px] text-tart-muted">محمد یحیی‌پور · بنیان‌گذار و رئیس اتحادیهٔ نانوایان کاشمر</figcaption>
          </figure>
          <div>
            <p className="text-xs font-bold text-tart-red-dark">آدم‌های پشت نان</p>
            <h2 id="founder-teaser-title" className="mt-2 text-2xl font-extrabold md:text-3xl">
              قصهٔ تارت، قصهٔ <span className="text-tart-red">ساختن</span> است.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-8 text-tart-muted">
              محمد یحیی‌پور متولد ۱۳۶۲ است؛ کارآفرینی که مسیرش را با یک باور روشن آغاز کرد: نان خوب می‌تواند هم سفره‌ای سالم‌تر بسازد و هم برای شهر، کار و امید بیاورد.
            </p>
            <blockquote className="mt-4 border-r-4 border-tart-red pr-4 text-base font-bold text-tart-brown">«نان خوب، بخشی از هویت هر شهر است.»</blockquote>
            <ul className="mt-5 flex flex-wrap gap-2 text-[11px] font-bold text-tart-brown">
              {["متولد ۱۳۶۲", "تأسیس مجتمع ۱۳۸۹", "فعالیت صنفی از ۱۳۹۴", "ریاست اتحادیه از ۱۴۰۲"].map((fact) => (
                <li key={fact} className="rounded-full bg-tart-wheat px-3 py-1.5">{fact}</li>
              ))}
            </ul>
            <Link href="/about-founder" className="mt-6 inline-flex rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
              بیشتر دربارهٔ محمد یحیی‌پور ←
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="honors-teaser-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">افتخار برای یک شهر</p>
            <h2 id="honors-teaser-title" className="mt-2 text-2xl font-extrabold md:text-3xl">از کاشمر، تا سکوی ملی.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-8 text-tart-muted">
              مجتمع نان تارت در دو دورهٔ پیاپی جشنوارهٔ ملی نان کرمان مقام نخست را کسب کرده است؛ افتخاری برای تلاش جمعی نانوایان کاشمر.
            </p>
          </div>
          <Link href="/honors" className="text-sm font-bold text-tart-red-dark">افتخارات تارت ←</Link>
        </div>
        <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
          <figure className="overflow-hidden rounded-3xl bg-tart-wheat">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/content/award-ceremony-keraman-1280.webp"
              srcSet="/content/award-ceremony-keraman-640.webp 640w, /content/award-ceremony-keraman-1280.webp 1280w"
              sizes="(min-width: 1280px) 760px, 96vw"
              alt="گروهی از نانوایان کاشمر در آیین اختتامیه چهارمین جشنواره ملی نان کرمان"
              width={1280}
              height={643}
              loading="lazy"
              className="h-full max-h-[360px] w-full object-cover"
            />
            <figcaption className="flex flex-wrap justify-between gap-2 bg-white px-4 py-3 text-[11px] text-tart-muted">
              <span>آیین اختتامیهٔ چهارمین جشنوارهٔ ملی نان کرمان</span>
              <span>آرشیو مجتمع</span>
            </figcaption>
          </figure>
          <div className="grid grid-rows-[1fr_auto] gap-5">
            <figure className="overflow-hidden rounded-3xl bg-tart-wheat">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/content/award-moment-keraman-900.webp"
                srcSet="/content/award-moment-keraman-480.webp 480w, /content/award-moment-keraman-900.webp 900w"
                sizes="(min-width: 1280px) 480px, 96vw"
                alt="محمد یحیی‌پور در حال دریافت لوح مقام نخست جشنواره ملی نان کرمان"
                width={1280}
                height={1279}
                loading="lazy"
                className="h-full max-h-[300px] w-full object-cover"
              />
            </figure>
            <div className="rounded-3xl border border-tart-gold/25 bg-white p-5">
              <p className="font-latin text-[10px] font-bold tracking-[0.2em] text-tart-muted">Keraman · National Bread Festival</p>
              <h3 className="mt-1 text-lg font-extrabold">مقام نخست، دو دورهٔ پیاپی</h3>
              <p className="mt-2 text-sm leading-7 text-tart-muted">جشنوارهٔ ملی نان کرمان؛ داوری ملی کیفیت نان و فرصتی برای شناخته‌شدن ظرفیت نانوایان کاشمر.</p>
              <Link href="/honors" className="mt-3 inline-flex text-sm font-bold text-tart-red-dark">روایت افتخارات ←</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="order-title">
        <div className="mb-6">
          <p className="text-xs font-bold text-tart-red-dark">مسیر کوتاه تا نان تازه</p>
          <h2 id="order-title" className="mt-2 text-2xl font-extrabold md:text-3xl">سفارش، در سه قدم.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-8 text-tart-muted">ثبت سفارش از همین سایت فعال است؛ موجودی روزانه و ظرفیت هر بازهٔ تحویل هنگام سفارش بررسی می‌شود.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {orderSteps.map(([number, title, body]) => (
            <article key={number} className="relative rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-tart-red/10 font-nums text-lg font-extrabold text-tart-red-dark">{number}</span>
              <h3 className="mt-4 text-base font-extrabold">{title}</h3>
              <p className="mt-2 text-sm leading-7 text-tart-muted">{body}</p>
            </article>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/products" className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">شروع انتخاب نان</Link>
          <Link href="/shipping" className="rounded-full border border-tart-charcoal/10 bg-white px-6 py-3 text-sm font-bold transition hover:border-tart-red/40">شرایط ارسال و بازگشت</Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="testi-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">از نگاه مشتریان</p>
            <h2 id="testi-title" className="mt-2 text-2xl font-extrabold md:text-3xl">اعتماد ۴.۶ از ۵.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-8 text-tart-muted">امتیاز کاربران در پلتفرم‌های محلی؛ نمونه‌ای از بازخوردهایی که هر روز از سفره‌های کاشمر می‌رسد.</p>
          </div>
          <Link href="/testimonials" className="text-sm font-bold text-tart-red-dark">همهٔ بازخوردها ←</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {testimonials.slice(0, 5).map((item) => (
            <article key={item.id} className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.04)]">
              <p aria-label={`امتیاز ${item.rating} از ۵`} className="font-nums tracking-[0.15em] text-tart-gold">{"★".repeat(item.rating)}{"☆".repeat(Math.max(0, 5 - item.rating))}</p>
              <blockquote className="mt-2 text-sm leading-8 text-tart-charcoal">«{item.content}»</blockquote>
              <footer className="mt-4 flex items-center gap-3">
                <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-tart-wheat text-xs font-extrabold text-tart-brown">{item.customer_name.slice(0, 1)}</span>
                <span className="text-xs font-bold">
                  {item.customer_name}
                  <small className="block text-[10px] font-normal text-tart-muted">مشتری · کاشمر</small>
                </span>
              </footer>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="faq-title">
        <div className="mb-5">
          <p className="text-xs font-bold text-tart-red-dark">پاسخ‌های روشن</p>
          <h2 id="faq-title" className="mt-2 text-2xl font-extrabold md:text-3xl">پرسش‌های شما</h2>
          <p className="mt-2 max-w-2xl text-sm leading-8 text-tart-muted">دربارهٔ سفارش، پرداخت، ارسال و مشخصات محصولات؛ پاسخ کامل‌تر در صفحهٔ پرسش‌های متداول آمده است.</p>
        </div>
        <div className="divide-y divide-tart-charcoal/10 rounded-3xl border border-tart-charcoal/6 bg-white px-5">
          {faqs.map((faq) => (
            <details key={faq.id} className="group py-4">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-bold marker:hidden [&::-webkit-details-marker]:hidden">
                <span>{faq.question}</span>
                <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-tart-charcoal/15 text-tart-red-dark transition group-open:rotate-45">+</span>
              </summary>
              <p className="max-w-3xl pt-3 text-sm leading-8 text-tart-muted">{faq.answer}</p>
            </details>
          ))}
        </div>
        <Link href="/faq" className="mt-4 inline-flex text-sm font-bold text-tart-red-dark">همهٔ پرسش‌ها ←</Link>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16 pt-6">
        <div className="rounded-[2rem] bg-tart-red px-6 py-10 text-center text-white md:px-12">
          <p className="text-xs font-bold text-white/85">به کاشمر خوش آمدید</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">همین امروز نان تازه سفارش دهید.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-8 text-white/90">
            نان‌های تارت را ببینید، در سبد روز و بازهٔ دریافت را انتخاب کنید و سفارش‌تان را ثبت کنید؛ نان تازه، شناسهٔ بهداشتی و پخت روزانه در انتظار سفرهٔ شماست.
          </p>
          <Link href="/products" className="mt-6 inline-flex rounded-full bg-white px-7 py-3.5 font-bold text-tart-red-dark transition hover:bg-tart-cream">
            سفارش نان تازه ←
          </Link>
        </div>
      </section>
    </>
  );
}
