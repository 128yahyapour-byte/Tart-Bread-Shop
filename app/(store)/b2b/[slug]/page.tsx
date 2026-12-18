import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BAKERY_DAY_IDS,
  BAKERY_DAY_LABELS,
  BAKERY_STOCK_LABELS,
  bakeryIsOpenNow,
  bakeryJsonLd,
  bakeryLicenseValid,
  bakeryPhoneHref,
  bakeryTodayHours,
  breadLabel,
  faDigits,
  formatBakeryHours,
  formatBakeryPhone,
  loadBakery,
  loadBakerySettings,
  productStockState,
  wholesaleMinOrderFor,
  wholesaleTierRangeLabel,
  wholesaleTiersFor,
  wholesaleWindowTimeLabel,
  wholesaleWindowZoneNames,
  type BakerySettingsData,
  type WholesaleDeliveryWindow,
  type WholesaleDeliveryZone
} from "@/lib/bakeries";
import { tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { SITE_ORIGIN, safeJsonLd } from "@/lib/seo";
import StockChip from "@/components/b2b/StockChip";
import WholesaleRequestForm from "@/components/b2b/WholesaleRequestForm";

export const dynamic = "force-dynamic";

type PageProps = { params: { slug: string } };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const bakery = await loadBakery(params.slug);
    if (!bakery) return { title: "نانوایی پیدا نشد" };
    const productNames = bakery.products.slice(0, 3).map((product) => product.name).join("، ");
    const more = bakery.products.length > 3 ? " و دیگر نان‌ها" : "";
    return {
      title: `عمده‌فروشی ${bakery.name}`,
      description: `عمده‌فروشی نان از ${bakery.name} در ${bakery.neighborhood} کاشمر؛ ${productNames}${more} با قیمت عمده و موجودی روز، ساعات کاری هفتگی، تلفن و فرم درخواست عمده‌فروشی.`,
      alternates: { canonical: `/b2b/${bakery.slug}` }
    };
  } catch {
    return { title: "نان تارت عمده", alternates: { canonical: "/b2b" } };
  }
}

export default async function BakeryPage({ params }: PageProps) {
  let settings: BakerySettingsData | null = null;
  let bakery: BakerySettingsData["bakeries"][number] | null = null;
  let deliveryZones: WholesaleDeliveryZone[] = [];
  let deliveryWindows: WholesaleDeliveryWindow[] = [];
  try {
    settings = await loadBakerySettings();
    bakery = settings.bakeries.find((item) => item.slug === params.slug) ?? null;
    deliveryZones = settings.deliveryZones;
    deliveryWindows = settings.deliveryWindows;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.";
    return (
      <div className="mx-auto max-w-3xl px-5 py-14">
        <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
          <Link href="/" className="hover:text-tart-red-dark">خانه</Link>
          <span className="mx-2">/</span>
          <Link href="/b2b" className="hover:text-tart-red-dark">نان تارت عمده</Link>
        </nav>
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-5 text-sm leading-7 text-tart-red-dark">
          {message}
        </p>
        <Link href="/b2b" className="mt-5 inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white">
          بازگشت به نانوایی‌های کاشمر
        </Link>
      </div>
    );
  }
  if (!bakery) notFound();

  const now = new Date();
  const openNow = bakeryIsOpenNow(bakery, now);
  const today = bakeryTodayHours(bakery, now);
  const licenseValid = bakeryLicenseValid(bakery);
  const minOrder = wholesaleMinOrderFor(bakery);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "نان تارت عمده", item: `${SITE_ORIGIN}/b2b` },
          { "@type": "ListItem", position: 3, name: bakery.name, item: `${SITE_ORIGIN}/b2b/${bakery.slug}` }
        ]
      },
      bakeryJsonLd(bakery)
    ]
  };

  const formProducts = bakery.products.map((product) => ({
    name: product.name,
    breadLabel: breadLabel(product.bread),
    priceLabel: formatToman(product.wholesalePrice),
    stock: product.stock,
    stockLabel: BAKERY_STOCK_LABELS[productStockState(product)]
  }));

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      <section className="border-b border-tart-charcoal/6 bg-gradient-to-b from-tart-wheat/60 to-tart-cream px-5 py-12 md:py-16">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="مسیر" className="mb-5 text-xs text-tart-muted">
            <Link href="/" className="hover:text-tart-red-dark">خانه</Link>
            <span className="mx-2">/</span>
            <Link href="/b2b" className="hover:text-tart-red-dark">نان تارت عمده</Link>
            <span className="mx-2">/</span>
            <span>{bakery.name}</span>
          </nav>
          <p className="text-sm font-bold text-tart-red-dark">
            نانوایی کاشمر · {bakery.neighborhood}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold leading-[1.4] md:text-5xl">{bakery.name}</h1>
            <span
              className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                openNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
              }`}
            >
              {openNow ? "باز" : "بسته"}
            </span>
          </div>
          <p className="mt-4 text-sm leading-8 text-tart-muted">
            صاحب نانوایی: <strong className="text-tart-charcoal">{bakery.owner}</strong> · ساعت کاری امروز ({today.label}):{" "}
            <strong className="text-tart-charcoal">{formatBakeryHours(today.hours)}</strong>
          </p>
          <p className="mt-2 inline-flex rounded-full bg-tart-gold/15 px-3 py-1.5 text-xs font-bold text-tart-brown">
            حداقل سفارش عمده: {faNumber(minOrder)} عدد
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1fr_360px] md:py-14">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="bakery-contact" className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 id="bakery-contact" className="text-lg font-extrabold">نشانی، تلفن و مجوز بهداشتی</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-tart-muted">تلفن</dt>
                <dd className="mt-1">
                  <a href={bakeryPhoneHref(bakery.phone)} className="font-bold text-tart-red-dark hover:underline" dir="ltr">
                    {formatBakeryPhone(bakery.phone)}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-tart-muted">محله</dt>
                <dd className="mt-1 font-bold">{bakery.neighborhood}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-tart-muted">نشانی</dt>
                <dd className="mt-1 leading-7">{bakery.address}</dd>
              </div>
              <div>
                <dt className="text-xs text-tart-muted">شناسهٔ بهداشتی</dt>
                <dd className="mt-1 font-nums font-bold">{faDigits(bakery.healthId)}</dd>
              </div>
              <div>
                <dt className="text-xs text-tart-muted">وضعیت مجوز بهداشتی</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      licenseValid ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
                    }`}
                  >
                    {licenseValid ? "معتبر" : "منقضی"}
                  </span>
                  <span className="text-xs text-tart-muted">
                    تاریخ انقضا: {formatJalali(`${bakery.healthExpiry}T12:00:00+03:30`, true)}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="bakery-hours" className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 id="bakery-hours" className="text-lg font-extrabold">ساعات کاری هفتگی</h2>
            <table className="mt-4 w-full text-sm">
              <caption className="sr-only">ساعات کاری هفتهٔ نانوایی</caption>
              <thead className="text-xs text-tart-muted">
                <tr>
                  <th scope="col" className="pb-2 text-right font-bold">روز</th>
                  <th scope="col" className="pb-2 text-right font-bold">وضعیت</th>
                  <th scope="col" className="pb-2 text-right font-bold">ساعت کاری</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tart-charcoal/8">
                {BAKERY_DAY_IDS.map((dayId) => {
                  const hours = bakery.hours[dayId];
                  const isToday = dayId === today.dayId;
                  return (
                    <tr key={dayId} className={isToday ? "bg-tart-wheat/40" : ""}>
                      <th scope="row" className="py-2.5 text-right font-bold">
                        {BAKERY_DAY_LABELS[dayId]}
                        {isToday && <span className="mr-2 rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] text-tart-red-dark">امروز</span>}
                      </th>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            hours.open ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"
                          }`}
                        >
                          {hours.open ? "باز" : "بسته"}
                        </span>
                      </td>
                      <td className="py-2.5 font-nums">{formatBakeryHours(hours)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section aria-labelledby="bakery-products">
            <h2 id="bakery-products" className="text-lg font-extrabold">محصولات و موجودی روز</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">
              قیمت عمده، موجودی روز و ظرفیت عمده‌فروشی هر نان؛ برای درخواست، در فرم کنار همین صفحه تعداد را بنویسید.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {bakery.products.map((product, index) => (
                <article
                  key={`${product.bread}-${product.name}-${index}`}
                  className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.04)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold">{product.name}</h3>
                      <p className="mt-1 text-[11px] text-tart-muted">{breadLabel(product.bread)}</p>
                    </div>
                    <StockChip state={productStockState(product)} />
                  </div>
                  <dl className="mt-3 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-tart-muted">قیمت عمده پایه</dt>
                      <dd className="font-nums font-bold">{formatToman(product.wholesalePrice)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-tart-muted">موجودی روز</dt>
                      <dd className="font-nums font-bold">{faNumber(product.stock)} عدد</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-tart-muted">ظرفیت عمده‌فروشی</dt>
                      <dd className="font-nums font-bold">{faNumber(product.wholesaleCapacity)} عدد</dd>
                    </div>
                  </dl>
                  {(() => {
                    const tiers = wholesaleTiersFor(product);
                    return (
                      <div className="mt-3 border-t border-tart-charcoal/8 pt-3">
                        <p className="text-[11px] font-bold text-tart-muted">پلکان قیمت عمده بر اساس تعداد</p>
                        <ul className="mt-2 space-y-1.5">
                          {tiers.map((tier, tierIndex) => (
                            <li
                              key={tier.minQty}
                              className="flex items-center justify-between gap-2 rounded-lg bg-tart-cream/70 px-2.5 py-1.5 text-[11px]"
                            >
                              <span>{wholesaleTierRangeLabel(tiers, tierIndex)}</span>
                              <strong className="font-nums text-tart-charcoal">{formatToman(tier.price)}</strong>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}
                </article>
              ))}
            </div>
          </section>

          <section aria-labelledby="bakery-delivery-windows" className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 id="bakery-delivery-windows" className="text-lg font-extrabold">بازه‌های ارسال عمده</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">
              محدوده‌های داخل کاشمر و ظرفیت هر بازه برای هر روز؛ ظرفیت هنگام تأیید سفارش عمده روی سرور رزرو می‌شود و
              پس از پر شدن، بازه بسته می‌شود.
            </p>
            {deliveryWindows.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {deliveryWindows.map((window) => {
                  const zoneNames = wholesaleWindowZoneNames(window, deliveryZones);
                  return (
                    <article key={window.id} className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-extrabold">{window.label}</h3>
                        <span className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                          ظرفیت: {faNumber(window.capacity)} عدد
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-nums font-bold text-tart-charcoal">
                        {wholesaleWindowTimeLabel(window)}
                      </p>
                      <p className="mt-1 text-[11px] leading-6 text-tart-muted">
                        محدوده‌ها: {zoneNames.length ? zoneNames.join("، ") : "—"}
                      </p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-tart-charcoal/15 p-4 text-xs leading-6 text-tart-muted">
                هنوز بازهٔ ارسال عمده‌ای تعریف نشده است؛ مدیران از بخش تنظیمات آن را مشخص می‌کنند.
              </p>
            )}
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/account/b2b" className="inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
              سبد عمده‌فروشی
            </Link>
            <Link href="/b2b" className="inline-flex rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal hover:border-tart-red/40">
              بازگشت به همهٔ نانوایی‌های کاشمر
            </Link>
          </div>
        </div>

        <aside className="md:sticky md:top-24 md:self-start">
          <WholesaleRequestForm
            bakerySlug={bakery.slug}
            bakeryName={bakery.name}
            minDate={tehranToday()}
            products={formProducts}
          />
        </aside>
      </section>
    </div>
  );
}
