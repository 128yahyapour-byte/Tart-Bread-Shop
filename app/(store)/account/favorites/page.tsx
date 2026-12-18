import Link from "next/link";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { formatToman } from "@/lib/money";
import AddToCartButton from "@/components/cart/AddToCartButton";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "نان‌های محبوب من | نان تارت کاشمر" };

export default async function FavoritesPage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const { data: saved } = session && supabase
    ? await supabase
        .from("favorites")
        .select("product_id, created_at")
        .eq("customer_id", session.customer.id)
        .order("created_at", { ascending: false })
    : { data: [] };

  const productIds = (saved ?? []).map((entry) => entry.product_id);
  const [{ data: products }, { data: images }] = supabase && productIds.length
    ? await Promise.all([
        supabase
          .from("products")
          .select("id, name, slug, short_description, price, health_id, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty")
          .in("id", productIds),
        supabase
          .from("product_images")
          .select("product_id, url, alt_text, is_cover, sort_order")
          .in("product_id", productIds)
          .order("sort_order")
      ])
    : [{ data: [] }, { data: [] }];

  const productById = new Map((products ?? []).map((product) => [product.id, product]));
  const imageByProduct = new Map<string, { url: string; alt_text: string | null }>();
  for (const image of images ?? []) {
    if (!imageByProduct.has(image.product_id) || image.is_cover) {
      imageByProduct.set(image.product_id, { url: image.url, alt_text: image.alt_text });
    }
  }
  const favorites = productIds.flatMap((id) => {
    const product = productById.get(id);
    return product ? [product] : [];
  });
  const today = tehranToday();
  const waitingIds = new Set<string>();
  if (session && supabase && productIds.length) {
    const { data: waits } = await supabase
      .from("product_wait_requests")
      .select("product_id")
      .eq("customer_id", session.customer.id)
      .eq("wait_date", today)
      .in("product_id", productIds);
    for (const wait of waits ?? []) waitingIds.add(wait.product_id);
  }

  return (
    <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="favorites-title">
      <div className="mb-5">
        <p className="text-xs font-bold text-tart-red-dark">انتخاب‌های ذخیره‌شده</p>
        <h2 id="favorites-title" className="mt-1 text-2xl font-extrabold">نان‌های محبوب من</h2>
        <p className="mt-2 text-sm leading-7 text-tart-muted">نان‌هایی که دوست دارید، همراه با قیمت و موجودی امروز.</p>
      </div>

      {favorites.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-tart-cream/60 px-5 py-12 text-center">
          <span aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white text-tart-red">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7"><path strokeLinecap="round" strokeLinejoin="round" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></svg>
          </span>
          <h3 className="mt-4 text-lg font-extrabold">هنوز نانی ذخیره نکرده‌اید</h3>
          <p className="mt-2 text-sm text-tart-muted">در فروشگاه، قلب کنار نان‌های موردعلاقه‌تان را بزنید تا اینجا نگه‌شان داریم.</p>
          <Link href="/products" className="mt-5 inline-flex rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">دیدن نان‌ها</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {favorites.map((product: any) => {
            const remaining = !product.is_active || !product.is_available_today
              ? 0
              : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
            const image = imageByProduct.get(product.id);
            const stockLabel = !product.is_active
              ? "فعلاً عرضه نمی‌شود"
              : !product.is_available_today
                ? "امروز عرضه نمی‌شود"
                : remaining === 0
                  ? "ناموجود امروز"
                  : remaining < 0
                    ? "قابل سفارش"
                    : `${remaining.toLocaleString("fa-IR")} عدد موجود`;
            return (
              <article key={product.id} className="flex flex-col rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_20px_rgba(26,26,26,.04)]">
                <div className="relative mb-3">
                  {product.is_active ? (
                    <Link href={`/products/${product.slug}`} className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image.url} alt={image.alt_text ?? product.name} className="h-full w-full object-cover" loading="lazy" />
                      ) : <span className="font-latin text-[10px] font-bold text-tart-brown/60">TART BREAD</span>}
                    </Link>
                  ) : (
                    <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image.url} alt={image.alt_text ?? product.name} className="h-full w-full object-cover opacity-60" loading="lazy" />
                      ) : <span className="font-latin text-[10px] font-bold text-tart-brown/60">TART BREAD</span>}
                    </div>
                  )}
                  <FavoriteButton productId={product.id} isSignedIn initialFavorite returnTo="/account/favorites" className="absolute left-3 top-3 z-10" />
                </div>
                <h3 className="text-sm font-extrabold">
                  {product.is_active ? <Link href={`/products/${product.slug}`} className="hover:text-tart-red">{product.name}</Link> : product.name}
                </h3>
                {product.short_description && <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-tart-muted">{product.short_description}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-nums text-xs text-tart-red-dark">{product.price > 0 ? formatToman(product.price, false) : "قیمت روز تماس"}</strong>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${remaining === 0 ? "bg-tart-charcoal/6 text-tart-muted" : "bg-tart-green/10 text-tart-green"}`}>{stockLabel}</span>
                </div>
                <AddToCartButton
                  productId={product.id}
                  slug={product.slug}
                  name={product.name}
                  price={Number(product.price) || 0}
                  minQty={product.min_order_qty ?? 1}
                  maxQty={product.max_order_qty ?? 20}
                  remaining={remaining < 0 ? 99 : remaining}
                  image={image?.url ?? null}
                  hasPrice={Number(product.price) > 0}
                />
                {product.is_active && remaining === 0 && (
                  <NotifyMeButton
                    productId={product.id}
                    isSignedIn
                    initialWaiting={waitingIds.has(product.id)}
                    returnTo="/account/favorites"
                    className="mt-2"
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
