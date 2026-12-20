import type { Metadata } from "next";
import Link from "next/link";
import {
  BAKERY_BREAD_IDS,
  BAKERY_BREADS,
  bakeryIsOpenNow,
  bakeryJsonLd,
  bakeryLicenseValid,
  bakeryPhoneHref,
  bakeryTodayHours,
  formatBakeryHours,
  formatBakeryPhone,
  loadBakeries,
  productStockState,
  type Bakery,
  type BakeryBread
} from "@/lib/bakeries";
import { SITE_ORIGIN, safeJsonLd } from "@/lib/seo";
import { formatToman, faNumber } from "@/lib/money";
import StockChip from "@/components/b2b/StockChip";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "نان تارت عمده",
  description:
    "نان تارت عمده؛ همهٔ نانوایی‌های کاشمر در یک جا با وضعیت باز/بستهٔ همین حالا، ساعات کاری امروز، محصولات نان و موجودی روز؛ جست‌وجو و فیلتر بر اساس نان و «باز است».",
  alternates: { canonical: "/b2b" }
};

function normalizeSearch(value: string): string {
  return value.trim().toLowerCase().replace(/ي/g, "ی").replace(/ك/g, "ک");
}

export default async function B2BPage({
  searchParams
}: {
  searchParams: { q?: string; bread?: string; open?: string };
}) {
  const q = (searchParams.q ?? "").trim();
  const breadFilter = BAKERY_BREAD_IDS.includes(searchParams.bread as BakeryBread)
    ? (searchParams.bread as BakeryBread)
    : "";
  const openOnly = searchParams.open === "1";

  let bakeries: Bakery[] = [];
  let loadError = "";
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.";
  }

  const now = new Date();
  const needle = normalizeSearch(q);
  const listed = bakeries
    .map((bakery) => ({
      bakery,
      openNow: bakeryIsOpenNow(bakery, now),
      today: bakeryTodayHours(bakery, now)
    }))
    .filter((entry) => {
      if (breadFilter && !entry.bakery.products.some((product) => product.bread === breadFilter)) return false;
      if (openOnly && !entry.openNow) return false;
      if (!needle) return true;
      const haystack = normalizeSearch(
        [
          entry.bakery.name,
          entry.bakery.owner,
          entry.bakery.neighborhood,
          entry.bakery.address,
          ...entry.bakery.products.map((product) => product.name)
        ].join(" ")
      );
      return haystack.includes(needle);
    });

  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({
      q,
      bread: breadFilter,
      open: openOnly ? "1" : "",
      ...over
    });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    const query = params.toString();
    return query ? `/b2b?${query}` : "/b2b";
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "نان تارت عمده", item: `${SITE_ORIGIN}/b2b` }
        ]
      },
      {
        "@type": "ItemList",
        name: "نانوایی‌های کاشمر",
        url: `${SITE_ORIGIN}/b2b`,
        numberOfItems: listed.length,
        itemListElement: listed.map(({ bakery }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: bakeryJsonLd(bakery)
        }))
      }
    ]
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      <section className="bg-tart-red px-5 py-10 text-white md:py-12">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="مسیر" className="mb-4 text-xs text-white/80">
            <Link href="/" className="hover:text-white">خانه</Link>
            <span className="mx-2">/</span>
            <span>نان تارت عمده</span>
          </nav>
          <p className="text-sm font-bold text-white/85">همهٔ نانوایی‌های کاشمر، در یک جا</p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.4] md:text-5xl">نان تارت عمده</h1>
          <p className="mt-4 max-w-2xl text-sm leading-8 text-white/90">
            نانوایی‌های شهر کاشمر با وضعیت باز یا بستهٔ همین حالا، ساعات کاری امروز، محصولات نان و
            موجودی روز همراه با قیمت عمده؛ برای درخواست عمده‌فروشی به صفحهٔ هر نانوایی بروید.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-8 md:py-10">
        <form role="search" className="flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
          {breadFilter && <input type="hidden" name="bread" value={breadFilter} />}
          {openOnly && <input type="hidden" name="open" value="1" />}
          <input
            name="q"
            defaultValue={q}
            placeholder="جست‌وجوی نانوایی، محله یا نان…"
            className="min-w-44 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
          />
          <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">
            جست‌وجو
          </button>
          {(q || breadFilter || openOnly) && (
            <Link href="/b2b" className="rounded-full border border-tart-charcoal/10 px-4 py-2.5 text-xs font-bold text-tart-muted hover:border-tart-red/40">
              پاک کردن
            </Link>
          )}
        </form>

        <nav aria-label="فیلتر نان" className="mt-4 flex flex-wrap gap-2">
          <Link
            href={buildUrl({ bread: "" })}
            className={`inline-flex min-h-[48px] items-center rounded-full border px-4 py-2 text-xs font-bold transition ${
              !breadFilter
                ? "border-tart-red bg-tart-red text-white"
                : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
            }`}
          >
            همه
          </Link>
          {BAKERY_BREADS.map((bread) => (
            <Link
              key={bread.id}
              href={buildUrl({ bread: breadFilter === bread.id ? "" : bread.id })}
              className={`inline-flex min-h-[48px] items-center rounded-full border px-4 py-2 text-xs font-bold transition ${
                breadFilter === bread.id
                  ? "border-tart-red bg-tart-red text-white"
                  : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
              }`}
            >
              {bread.label}
            </Link>
          ))}
          <Link
            href={buildUrl({ open: openOnly ? "" : "1" })}
            className={`inline-flex min-h-[48px] items-center rounded-full border px-4 py-2 text-xs font-bold transition ${
              openOnly
                ? "border-tart-green bg-tart-green text-white"
                : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-green/40"
            }`}
          >
            باز است
          </Link>
        </nav>

        <p className="mt-4 text-xs text-tart-muted">
          {faNumber(listed.length)} نانوایی از {faNumber(bakeries.length)} نانوایی ثبت‌شدهٔ کاشمر
        </p>

        {loadError && (
          <p role="alert" className="mt-5 rounded-2xl border border-tart-red/20 bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
            {loadError}
          </p>
        )}

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {listed.map(({ bakery, openNow, today }) => (
            <article
              key={bakery.slug}
              className="flex flex-col rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_40px_rgba(217,38,38,.12)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold leading-7">
                    <Link href={`/b2b/${bakery.slug}`} className="hover:text-tart-red">
                      {bakery.name}
                    </Link>
                  </h2>
                  <p className="mt-1 text-xs leading-6 text-tart-muted">
                    {bakery.neighborhood} · صاحب: {bakery.owner}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    openNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
                  }`}
                >
                  {openNow ? "باز" : "بسته"}
                </span>
              </div>

              <p className="mt-3 text-xs leading-6 text-tart-muted">
                ساعت کاری امروز ({today.label}):{" "}
                <strong className="text-tart-charcoal">{formatBakeryHours(today.hours)}</strong>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-6 text-tart-muted">
                <a href={bakeryPhoneHref(bakery.phone)} dir="ltr" className="font-bold text-tart-red-dark hover:underline">
                  {formatBakeryPhone(bakery.phone)}
                </a>
                {!bakeryLicenseValid(bakery) && (
                  <span className="rounded-full bg-tart-red/8 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">
                    مجوز بهداشتی منقضی
                  </span>
                )}
              </p>

              <ul className="mt-3 space-y-2 border-t border-tart-charcoal/8 pt-3">
                {bakery.products.slice(0, 3).map((product, index) => (
                  <li key={`${bakery.slug}-${product.bread}-${product.name}-${index}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0">
                      <strong className="block truncate">{product.name}</strong>
                      <span className="text-[11px] text-tart-muted">قیمت عمده: {formatToman(product.wholesalePrice)}</span>
                    </span>
                    <StockChip state={productStockState(product)} />
                  </li>
                ))}
              </ul>
              {bakery.products.length > 3 && (
                <p className="mt-2 text-[11px] text-tart-muted">
                  + {faNumber(bakery.products.length - 3)} نان دیگر در صفحهٔ نانوایی
                </p>
              )}

              <div className="mt-auto pt-4">
                <Link
                  href={`/b2b/${bakery.slug}`}
                  className="inline-flex min-h-[48px] w-full justify-center rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark"
                >
                  درخواست عمده
                </Link>
              </div>
            </article>
          ))}
        </div>

        {!listed.length && !loadError && (
          <p className="mt-5 rounded-3xl border border-dashed border-tart-charcoal/15 p-10 text-center text-sm leading-7 text-tart-muted">
            {bakeries.length === 0
              ? "هنوز نانوایی‌ای در فهرست کاشمر ثبت نشده است."
              : "نانوایی با این جست‌وجو و فیلترها پیدا نشد؛ فیلترها را تغییر دهید."}
          </p>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="rounded-[2rem] bg-tart-red px-6 py-10 text-center text-white md:px-12">
          <p className="text-xs font-bold text-white/85">فروش عمده و صنفی</p>
          <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">نان تازه برای کسب‌وکار شما.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-8 text-white/90">
            نانوایی را انتخاب کنید، محصولات و تعداد را بنویسید و درخواست عمده‌فروشی را ثبت کنید؛ کد پیگیری
            همان‌جا نمایش داده می‌شود.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link href="/b2b/register" className="inline-flex rounded-full bg-white px-6 py-3 text-sm font-bold text-tart-red-dark">
              ثبت‌نام خریدار عمده
            </Link>
            <Link href="/products" className="inline-flex rounded-full border border-white/50 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10">
              دیدن نان‌های تارت ←
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
