import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { shopHomeCopy } from "@/lib/shop-content";
import { fallbackProducts } from "@/lib/catalog-fallback";

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  price: number;
  is_available_today: boolean;
  daily_stock?: number | null;
  daily_stock_used?: number | null;
  daily_stock_date?: string | null;
  min_order_qty?: number | null;
  max_order_qty?: number | null;
  product_images?: { url: string; alt_text: string | null; is_cover: boolean }[];
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: shopHomeCopy.metadataTitle,
  description: shopHomeCopy.metadataDescription
};

/** صفحهٔ اصلی = ماژول فروشگاه؛ فقط ویترین محصولات، جست‌وجو، سبد و خرید. */
export default async function HomePage() {
  const supabase = getSupabaseAdmin();
  let products: ProductRow[] = [];
  let dbError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, slug, price, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, product_images(url, alt_text, is_cover)")
      .eq("is_active", true)
      .order("is_featured", { ascending: false })
      .order("name")
      .limit(12);
    if (error) dbError = error.message;
    else products = (data ?? []) as ProductRow[];
  }
  if (!supabase || dbError) {
    products = fallbackProducts as unknown as ProductRow[];
    dbError = null;
  }

  return (
    <section className="mx-auto max-w-6xl px-5 py-6" aria-labelledby="shop-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">{shopHomeCopy.eyebrow}</p>
          <h1 id="shop-title" className="text-2xl font-extrabold sm:text-3xl">{shopHomeCopy.title}</h1>
        </div>
        <form action="/products" method="get" role="search" className="flex w-full gap-2 sm:w-auto">
          <label htmlFor="shop-search" className="sr-only">{shopHomeCopy.searchLabel}</label>
          <input
            id="shop-search"
            name="q"
            type="search"
            placeholder={shopHomeCopy.searchPlaceholder}
            className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 text-sm sm:w-64"
          />
          <button type="submit" className="flex-none rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red">
            {shopHomeCopy.searchSubmit}
          </button>
        </form>
      </div>

      {!isSupabaseConfigured() && products.length === 0 && (
        <p className="mt-4 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {shopHomeCopy.missingConfig}
        </p>
      )}
      {dbError && (
        <p className="mt-4 rounded-2xl border border-dashed border-tart-red/30 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          {shopHomeCopy.loadError}
        </p>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => {
          const cover = product.product_images?.find((image) => image.is_cover) ?? product.product_images?.[0];
          const remaining = !product.is_available_today
            ? 0
            : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
          return (
            <article
              key={product.id}
              className="flex flex-col rounded-3xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
            >
              <Link href={`/products/${product.slug}`} className="group block">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-white">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover.url}
                      srcSet={breadSrcSet(cover.url)}
                      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                      alt={cover.alt_text ?? product.name}
                      className="h-full w-full object-contain p-2"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span className="font-latin text-xs font-bold text-tart-brown/60">TART BREAD</span>
                  )}
                </div>
                <h2 className="mt-3 text-base font-extrabold leading-7 group-hover:text-tart-red">{product.name}</h2>
              </Link>
              <div className="mt-auto pt-2">
                <strong className="block font-nums text-base font-extrabold text-tart-red-dark">
                  {product.price > 0 ? formatToman(product.price) : shopHomeCopy.priceByCall}
                </strong>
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
            {shopHomeCopy.empty}
          </p>
        )}
      </div>
    </section>
  );
}
