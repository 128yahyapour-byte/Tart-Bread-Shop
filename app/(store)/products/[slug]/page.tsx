import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import ProductGallery from "@/components/cart/ProductGallery";
import ProductOrderBox from "@/components/cart/ProductOrderBox";
import AddToCartButton from "@/components/cart/AddToCartButton";
import RelatedBreads from "@/components/cart/RelatedBreads";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";
import ProductReviews from "@/components/content/ProductReviews";
import { getCustomerSession } from "@/lib/auth/session";
import { formatToman } from "@/lib/money";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { productIsUnavailableToday } from "@/lib/waitlist";
import { getRelatedBreads, type RelatedBread } from "@/lib/related-breads";
import { breadSrcSet } from "@/lib/images";
import { fallbackProducts } from "@/lib/catalog-fallback";
import { cleanBrandTitle } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const supabase = getSupabaseAdmin();
  const { data: product } = supabase
    ? await supabase.from("products").select("name, meta_title, meta_description, short_description").eq("slug", params.slug).maybeSingle()
    : { data: null };
  if (!product) {
    const fallback = fallbackProducts.find((item) => item.slug === params.slug);
    if (!fallback) return { title: "محصول پیدا نشد" };
    return {
      title: cleanBrandTitle(fallback.name) || fallback.name,
      description: (fallback as any).meta_description ?? fallback.short_description ?? undefined,
      alternates: { canonical: `/products/${params.slug}` }
    };
  }
  return {
    title: cleanBrandTitle(product.meta_title) || product.name,
    description: product.meta_description ?? product.short_description ?? undefined,
    alternates: { canonical: `/products/${params.slug}` }
  };
}

export default async function ProductDetailPage({ params }: { params: { slug: string } }) {
  const supabase = getSupabaseAdmin();
  let product: any = null;
  let images: any[] = [];
  let relatedProducts: any[] = [];
  let companionBreads: RelatedBread[] = [];
  let reviews: any[] = [];

  if (supabase) {
    const { data } = await supabase
      .from("products")
      .select("*, categories(name, slug)")
      .eq("slug", params.slug)
      .eq("is_active", true)
      .maybeSingle();
    product = data;
    if (product) {
      const [imagesResult, relatedResult, reviewsResult, companionResult] = await Promise.all([
        supabase.from("product_images").select("id, url, alt_text, is_cover").eq("product_id", product.id).order("sort_order").order("created_at"),
        supabase
          .from("products")
          .select("id, name, slug, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, product_images(url, alt_text, is_cover, sort_order)")
          .eq("is_active", true)
          .neq("id", product.id)
          .limit(3),
        supabase
          .from("product_reviews")
          .select("id, rating, title, content, created_at, is_verified_purchase, admin_reply")
          .eq("product_id", product.id)
          .eq("status", "approved")
          .order("created_at", { ascending: false })
          .limit(20),
        getRelatedBreads(supabase, [product.id], [product.id])
      ]);
      images = (imagesResult.data ?? []) as any[];
      relatedProducts = relatedResult.data ?? [];
      reviews = (reviewsResult.data ?? []) as any[];
      companionBreads = companionResult;
    }
  }

  if (!product) {
    const fallback = fallbackProducts.find((item) => item.slug === params.slug);
    if (!fallback) notFound();
    product = fallback;
    images = fallback.product_images.map((image, index) => ({ id: `${fallback.id}-img-${index}`, ...image }));
    relatedProducts = fallbackProducts.filter((item) => item.slug !== fallback.slug).slice(0, 3);
  }

  const session = await getCustomerSession();
  const { data: favorites } = session && supabase
    ? await supabase
        .from("favorites")
        .select("product_id")
        .eq("customer_id", session.customer.id)
        .in("product_id", [product.id, ...relatedProducts.map((related: any) => related.id)])
    : { data: [] };
  const favoriteIds = new Set((favorites ?? []).map((favorite) => favorite.product_id));
  const remaining = dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));

  const today = tehranToday();
  const waitingIds = new Set<string>();
  if (session && supabase) {
    const { data: waits } = await supabase
      .from("product_wait_requests")
      .select("product_id")
      .eq("customer_id", session.customer.id)
      .eq("wait_date", today)
      .in("product_id", [product.id, ...relatedProducts.map((related: any) => related.id)]);
    for (const wait of waits ?? []) waitingIds.add(wait.product_id);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: product.name,
        description: product.short_description ?? product.description ?? "",
        sku: product.slug,
        brand: { "@type": "Brand", name: "مجتمع نان تارت" },
        ...(Number(product.rating_count) > 0
          ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(product.rating_average), reviewCount: Number(product.rating_count) } }
          : {}),
        manufacturer: { "@id": "https://nantart.ir/#bakery" },
        additionalProperty: product.weight_grams
          ? { "@type": "PropertyValue", name: "وزن", value: `${product.weight_grams} گرم` }
          : undefined,
        offers: {
          "@type": "Offer",
          priceCurrency: "IRR",
          ...(product.price > 0
            ? { price: product.price * 10, availability: remaining !== 0 && product.is_available_today ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" }
            : { availability: "https://schema.org/PreOrder" }),
          url: `https://nantart.ir/products/${product.slug}`
        }
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: "https://nantart.ir/" },
          { "@type": "ListItem", position: 2, name: "نان‌های تارت", item: "https://nantart.ir/products" },
          { "@type": "ListItem", position: 3, name: product.name, item: `https://nantart.ir/products/${product.slug}` }
        ]
      }
    ]
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-5 md:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-tart-muted" aria-label="مسیر">
        <Link href="/" className="hover:text-tart-red">خانه</Link>
        <span aria-hidden="true">/</span>
        <Link href="/products" className="hover:text-tart-red">نان‌های تارت</Link>
        {product.categories?.name && (
          <>
            <span aria-hidden="true">/</span>
            <Link href={`/products?category=${product.category_id}`} className="hover:text-tart-red">{product.categories.name}</Link>
          </>
        )}
      </nav>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] md:items-start md:gap-10">
        <div className="md:sticky md:top-24">
          <ProductGallery images={images} name={product.name} viewTransitionId={`cart-item-${product.id}`} />
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-2 flex flex-wrap gap-2 text-xs font-bold">
              {product.categories?.name && <span className="rounded-full bg-tart-red/8 px-3 py-1 text-tart-red-dark">{product.categories.name}</span>}
              {product.is_featured && <span className="rounded-full bg-tart-gold/15 px-3 py-1 text-tart-brown">ویژهٔ تارت</span>}
            </div>
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-[clamp(1.7rem,4.6vw,2.35rem)] font-extrabold leading-[1.4] tracking-[-0.015em]">{product.name}</h1>
              <FavoriteButton
                productId={product.id}
                isSignedIn={Boolean(session)}
                initialFavorite={favoriteIds.has(product.id)}
                returnTo={`/products/${product.slug}`}
              />
            </div>
            {product.short_description && <p className="mt-2.5 text-sm leading-8 text-tart-ink-soft">{product.short_description}</p>}
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-medium">
            {product.health_id && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-tart-green/10 px-3 py-1.5 text-tart-green">
                ✓ {product.health_id}
              </span>
            )}
            {product.is_available_today ? (
              <span className="rounded-full bg-tart-cream px-3 py-1.5 text-tart-brown">پخت امروز</span>
            ) : (
              <span className="rounded-full bg-tart-charcoal/6 px-3 py-1.5 text-tart-muted">امروز پخت نمی‌شود</span>
            )}
            {product.weight_grams && <span className="rounded-full bg-tart-cream px-3 py-1.5 font-nums text-tart-brown">{product.weight_grams.toLocaleString("fa-IR")} گرم</span>}
          </div>

          {/* جعبهٔ سفارش پیش از توضیحات و جدول مشخصات می‌آید تا قیمت و افزودن به سبد در دسترس باشد */}
          <ProductOrderBox
            productId={product.id}
            slug={product.slug}
            name={product.name}
            price={product.price}
            image={images.find((image: any) => image.is_cover)?.url ?? images[0]?.url ?? null}
            minQty={product.min_order_qty ?? 1}
            maxQty={product.max_order_qty ?? 20}
            remaining={!product.is_available_today ? 0 : remaining < 0 ? 99 : remaining}
          />

          {productIsUnavailableToday(product, today) && (
            <NotifyMeButton
              productId={product.id}
              isSignedIn={Boolean(session)}
              initialWaiting={waitingIds.has(product.id)}
              returnTo={`/products/${product.slug}`}
              className="mt-3"
            />
          )}

          {product.description && (
            <div className="rounded-card border border-tart-line bg-tart-surface p-5">
              <h2 className="text-sm font-extrabold text-tart-ink">دربارهٔ این نان</h2>
              <p className="mt-2 text-sm leading-8 text-tart-ink-soft">{product.description}</p>
            </div>
          )}

          <ul className="divide-y divide-tart-line overflow-hidden rounded-card border border-tart-line bg-tart-surface text-sm">
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <span className="text-tart-muted">وزن</span>
              <strong className="font-nums text-left">{product.weight_grams ? `${product.weight_grams.toLocaleString("fa-IR")} گرم` : "پس از تأیید مجتمع"}</strong>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <span className="text-tart-muted">ترکیبات</span>
              <strong className="text-left">{product.ingredients || "پس از تأیید مجتمع"}</strong>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <span className="text-tart-muted">زمان پخت</span>
              <strong className="font-nums text-left">{product.bake_time_minutes ? `${Number(product.bake_time_minutes).toLocaleString("fa-IR")} دقیقه` : "پس از تأیید مجتمع"}</strong>
            </li>
            <li className="flex items-start justify-between gap-4 px-4 py-3">
              <span className="text-tart-muted">{product.health_id?.startsWith("دارای") ? "وضعیت بهداشتی" : "شناسهٔ بهداشتی"}</span>
              <strong className="text-left">{product.health_id || "پس از تأیید مجتمع"}</strong>
            </li>
            {product.shelf_life_days ? (
              <li className="flex items-start justify-between gap-4 px-4 py-3">
                <span className="text-tart-muted">مدت نگهداری</span>
                <strong className="font-nums text-left">{Number(product.shelf_life_days).toLocaleString("fa-IR")} روز</strong>
              </li>
            ) : null}
            {product.allergens ? (
              <li className="flex items-start justify-between gap-4 px-4 py-3">
                <span className="text-tart-muted">حساسیت‌زاها</span>
                <strong className="text-left">{product.allergens}</strong>
              </li>
            ) : null}
          </ul>

          {product.storage_instructions && (
            <p className="rounded-2xl bg-tart-cream p-4 text-xs leading-7 text-tart-brown">نگهداری: {product.storage_instructions}</p>
          )}
        </div>
      </div>

      <RelatedBreads productId={product.id} initialItems={companionBreads} className="mt-10" />

      <ProductReviews
        productId={product.id}
        ratingAverage={Number(product.rating_average) || 0}
        ratingCount={Number(product.rating_count) || 0}
        reviews={reviews as any[]}
      />

      {relatedProducts.length > 0 && (
        <section className="mt-14" aria-labelledby="related-title">
          <h2 id="related-title" className="mb-4 text-lg font-semibold">نان‌های مرتبط</h2>
          <div className="grid gap-5 sm:grid-cols-3">
            {relatedProducts.map((related: any) => {
              const relatedRemaining = !related.is_available_today ? 0 : dailyStockRemaining(related.daily_stock, dailyStockUsedToday(related));
              const relatedCover = related.product_images?.find((image: any) => image.is_cover) ?? related.product_images?.[0];
              return (
                <div key={related.id} className="scroll-reveal rounded-card border border-tart-line bg-tart-surface p-4 shadow-soft">
                  <div className="relative mb-3">
                    <Link href={`/products/${related.slug}`} className="grid aspect-square place-items-center overflow-hidden rounded-inner bg-tart-surface-sunken">
                      {relatedCover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={relatedCover.url} srcSet={breadSrcSet(relatedCover.url)} sizes="(min-width: 640px) 33vw, 100vw" alt={relatedCover.alt_text ?? related.name} className="h-full w-full object-contain p-2" loading="lazy" decoding="async" />
                      ) : (
                        <span className="text-xs text-tart-brown">نان تارت</span>
                      )}
                    </Link>
                    <FavoriteButton
                      productId={related.id}
                      isSignedIn={Boolean(session)}
                      initialFavorite={favoriteIds.has(related.id)}
                      returnTo={`/products/${product.slug}`}
                      className="absolute left-3 top-3 z-10"
                    />
                  </div>
                  <h3 className="text-sm font-semibold"><Link href={`/products/${related.slug}`} className="hover:text-tart-accent-strong">{related.name}</Link></h3>
                  <p className="mt-1 font-nums text-sm font-semibold text-tart-accent-strong">{related.price > 0 ? formatToman(related.price, false) : "قیمت روز"}</p>
                  <AddToCartButton
                    productId={related.id}
                    slug={related.slug}
                    name={related.name}
                    price={related.price}
                    image={relatedCover?.url ?? null}
                    minQty={related.min_order_qty ?? 1}
                    maxQty={related.max_order_qty ?? 20}
                    remaining={relatedRemaining < 0 ? 99 : relatedRemaining}
                    hasPrice={related.price > 0}
                  />
                  {relatedRemaining === 0 && (
                    <NotifyMeButton
                      productId={related.id}
                      isSignedIn={Boolean(session)}
                      initialWaiting={waitingIds.has(related.id)}
                      returnTo={`/products/${product.slug}`}
                      className="mt-2"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
