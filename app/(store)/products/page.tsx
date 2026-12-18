import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import AddToCartButton from "@/components/cart/AddToCartButton";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";
import { getCustomerSession } from "@/lib/auth/session";
import { formatToman, faNumber } from "@/lib/money";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { breadSrcSet } from "@/lib/images";
import { fallbackCategories, fallbackProducts } from "@/lib/catalog-fallback";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "نان‌های تارت",
  description: "نان تنوری، لواش اتوماتیک، تست، باگت، پیتزا، روغنی و فطیر؛ همه با شناسهٔ بهداشتی و پخت روزانه در کاشمر. با فیلتر دسته، موجودی و قیمت."
};

const PAGE_SIZE = 12;
const sortOptions: [string, string][] = [
  ["featured", "پیشنهاد تارت"],
  ["new", "تازه‌ترین"],
  ["popular", "پرطرفدارترین"],
  ["price_asc", "ارزان‌ترین"],
  ["price_desc", "گران‌ترین"]
];

export default async function ProductsPage({
  searchParams
}: {
  searchParams: { category?: string; q?: string; availability?: string; min?: string; max?: string; sort?: string; page?: string };
}) {
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const categoryId = searchParams.category ?? "";
  const availability = searchParams.availability ?? "";
  const min = Number(searchParams.min) || 0;
  const max = Number(searchParams.max) || 0;
  const sort = searchParams.sort ?? "featured";
  const page = Math.max(1, Number(searchParams.page) || 1);

  let categories: any[] = [];
  let count = 0;
  let products: any[] = [];
  if (supabase) {
    const { data: categoryRows } = await supabase.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order");
    categories = categoryRows ?? [];
    let query = supabase
      .from("products")
      .select("id, name, slug, short_description, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, is_featured, is_new, is_popular, categories(name), product_images(url, alt_text, is_cover, sort_order)", { count: "exact" })
      .eq("is_active", true);
    if (q) query = query.ilike("name", `%${q}%`);
    if (categoryId) query = query.eq("category_id", categoryId);
    if (availability === "today") query = query.eq("is_available_today", true);
    if (min > 0) query = query.gte("price", min);
    if (max > 0) query = query.lte("price", max);
    if (sort === "new") query = query.order("published_at", { ascending: false });
    else if (sort === "popular") query = query.order("sold_count", { ascending: false });
    else if (sort === "price_asc") query = query.order("price", { ascending: true });
    else if (sort === "price_desc") query = query.order("price", { ascending: false });
    else query = query.order("is_featured", { ascending: false }).order("name");
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query.range(from, from + PAGE_SIZE - 1);
    if (!error) {
      products = data ?? [];
      count = exact ?? 0;
    }
  }
  if (!supabase || count === 0 && products.length === 0 && !q && !categoryId && !availability && !min && !max) {
    categories = fallbackCategories;
    const queryText = q.toLowerCase();
    let list = fallbackProducts.filter((item) => {
      if (queryText && !item.name.toLowerCase().includes(queryText) && !item.short_description.toLowerCase().includes(queryText)) return false;
      if (categoryId && item.category_id !== categoryId) return false;
      if (availability === "today" && !item.is_available_today) return false;
      if (min > 0 && item.price < min) return false;
      if (max > 0 && item.price > max) return false;
      return true;
    });
    if (sort === "new") list = [...list].sort((a, b) => b.published_at.localeCompare(a.published_at));
    else if (sort === "popular") list = [...list].sort((a, b) => Number(b.is_popular) - Number(a.is_popular));
    else if (sort === "price_asc") list = [...list].sort((a, b) => a.price - b.price);
    else if (sort === "price_desc") list = [...list].sort((a, b) => b.price - a.price);
    else list = [...list].sort((a, b) => Number(b.is_featured) - Number(a.is_featured));
    count = list.length;
    const from = (page - 1) * PAGE_SIZE;
    products = list.slice(from, from + PAGE_SIZE);
  }

  const session = await getCustomerSession();
  const favoriteIds = new Set<string>();
  if (session && supabase && products.length) {
    const { data: favorites } = await supabase
      .from("favorites")
      .select("product_id")
      .eq("customer_id", session.customer.id)
      .in("product_id", products.map((product) => product.id));
    for (const favorite of favorites ?? []) favoriteIds.add(favorite.product_id);
  }

  const today = tehranToday();
  const waitingIds = new Set<string>();
  if (session && supabase && products.length) {
    const { data: waits } = await supabase
      .from("product_wait_requests")
      .select("product_id")
      .eq("customer_id", session.customer.id)
      .eq("wait_date", today)
      .in("product_id", products.map((product) => product.id));
    for (const wait of waits ?? []) waitingIds.add(wait.product_id);
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({
      category: categoryId, q, availability, min: String(min || ""), max: String(max || ""), sort, page: String(page), ...over
    });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/products?${params.toString()}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="text-xs font-bold text-tart-red-dark">فروشگاه</p>
      <h1 className="mt-1 text-3xl font-extrabold">نان‌های تارت</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
        همه با شناسهٔ بهداشتی و پخت روزانه؛ موجودی امروز به‌صورت زنده نمایش داده می‌شود.
      </p>

      {!isSupabaseConfigured() && products.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <nav aria-label="دسته‌ها" className="mt-6 flex flex-wrap gap-2">
        <Link href={buildUrl({ category: "", page: "1" })} className={`rounded-full border px-4 py-2 text-xs font-bold transition ${!categoryId ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-white hover:border-tart-red/40"}`}>
          همه
        </Link>
        {(categories ?? []).map((category: any) => (
          <Link
            key={category.id}
            href={buildUrl({ category: category.id, page: "1" })}
            className={`rounded-full border px-4 py-2 text-xs font-bold transition ${categoryId === category.id ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-white hover:border-tart-red/40"}`}
          >
            {category.name}
          </Link>
        ))}
      </nav>

      <form className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
        {categoryId && <input type="hidden" name="category" value={categoryId} />}
        <input type="hidden" name="page" value="1" />
        <input name="q" defaultValue={q} placeholder="جست‌وجوی نان…" className="min-w-44 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm" />
        <select name="availability" defaultValue={availability} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
          <option value="">همه از نظر موجودی</option>
          <option value="today">موجود امروز</option>
        </select>
        <input name="min" type="number" min={0} dir="ltr" defaultValue={min || ""} placeholder="قیمت از" className="w-28 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm font-nums" />
        <input name="max" type="number" min={0} dir="ltr" defaultValue={max || ""} placeholder="تا" className="w-24 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm font-nums" />
        <select name="sort" defaultValue={sort} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
          {sortOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <button type="submit" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
      </form>

      <p className="mt-4 text-xs text-tart-muted">{faNumber(count)} محصول · صفحهٔ {faNumber(page)} از {faNumber(pages)}</p>

      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => {
          const remaining = !product.is_available_today ? 0 : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
          const cover = product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0];
          return (
            <article key={product.id} className="flex flex-col rounded-3xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(217,38,38,.14)]">
              <div className="relative mb-3">
                <Link href={`/products/${product.slug}`} className="grid aspect-square place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover.url} srcSet={breadSrcSet(cover.url)} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" alt={cover.alt_text ?? product.name} className="h-full w-full object-contain p-2" loading="lazy" decoding="async" />
                  ) : (
                    <span className="font-latin text-[10px] font-bold text-tart-brown/60">TART BREAD</span>
                  )}
                </Link>
                <FavoriteButton
                  productId={product.id}
                  isSignedIn={Boolean(session)}
                  initialFavorite={favoriteIds.has(product.id)}
                  returnTo={buildUrl({})}
                  className="absolute left-3 top-3 z-10"
                />
              </div>
              <div className="mb-1 flex flex-wrap gap-1">
                {product.is_new && <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">جدید</span>}
                {product.is_popular && <span className="rounded-full bg-tart-red/8 px-2 py-0.5 text-[9px] font-bold text-tart-red-dark">محبوب</span>}
              </div>
              <h2 className="text-base font-extrabold">
                <Link href={`/products/${product.slug}`} className="hover:text-tart-red">{product.name}</Link>
              </h2>
              {product.short_description && <p className="mt-1 line-clamp-2 text-xs leading-6 text-tart-muted">{product.short_description}</p>}
              <div className="mt-2 flex items-center justify-between text-xs">
                <strong className="font-nums text-tart-red-dark">{product.price > 0 ? formatToman(product.price, false) : "قیمت روز"}</strong>
                {product.health_id && <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[9px] text-tart-green">شناسهٔ بهداشتی</span>}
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
              {remaining === 0 && (
                <NotifyMeButton
                  productId={product.id}
                  isSignedIn={Boolean(session)}
                  initialWaiting={waitingIds.has(product.id)}
                  returnTo={buildUrl({})}
                  className="mt-2"
                />
              )}
            </article>
          );
        })}
        {products.length === 0 && (
          <p className="col-span-full rounded-3xl border border-dashed border-tart-charcoal/15 p-10 text-center text-sm text-tart-muted">
            نانی با این فیلترها پیدا نشد؛ فیلترها را تغییر دهید.
          </p>
        )}
      </div>

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2 text-xs font-bold">
          {page > 1 && <Link href={buildUrl({ page: String(page - 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">قبلی</Link>}
          <span className="text-tart-muted">صفحهٔ {faNumber(page)} از {faNumber(pages)}</span>
          {page < pages && <Link href={buildUrl({ page: String(page + 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">بعدی</Link>}
        </div>
      )}
    </div>
  );
}
