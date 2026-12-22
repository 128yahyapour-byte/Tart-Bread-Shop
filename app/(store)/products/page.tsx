import { getSupabaseAdmin } from "@/lib/supabase/server";
import ProductCatalog from "@/components/cart/ProductCatalog";
import { getCustomerSession } from "@/lib/auth/session";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { breadSrcSet } from "@/lib/images";
import { fallbackCategories, fallbackProducts } from "@/lib/catalog-fallback";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "نان‌های تارت",
  description: "نان تنوری، لواش اتوماتیک، تست، باگت، پیتزا، روغنی و فطیر؛ همه با شناسهٔ بهداشتی و پخت روزانه در کاشمر. با فیلتر دسته، موجودی و قیمت.",
  alternates: { canonical: "/products" }
};

const PAGE_SIZE = 12;
const PRODUCT_SELECT = "id, name, slug, category_id, short_description, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, weight_grams, pieces_count, is_featured, is_new, is_popular, categories(name), product_images(url, alt_text, is_cover, sort_order)";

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
  let featuredRow: any = null;
  let usingFallback = false;

  if (supabase) {
    const { data: categoryRows } = await supabase.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order");
    categories = categoryRows ?? [];
    let query = supabase
      .from("products")
      .select(PRODUCT_SELECT, { count: "exact" })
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
    const { data: featured } = await supabase
      .from("products")
      .select(PRODUCT_SELECT)
      .eq("is_active", true)
      .eq("is_featured", true)
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    featuredRow = featured ?? products.find((product) => product.is_featured) ?? null;
  }

  if (!supabase || count === 0 && products.length === 0 && !q && !categoryId && !availability && !min && !max) {
    usingFallback = true;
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
    if (!supabase) featuredRow = fallbackProducts.find((product) => product.is_featured) ?? null;
  }
  if (usingFallback) featuredRow = fallbackProducts.find((product) => product.is_featured) ?? null;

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

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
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

  const toCardProduct = (product: any) => {
    const cover = product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0];
    const remaining = !product.is_available_today ? 0 : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.short_description ?? null,
      price: Number(product.price) || 0,
      healthId: product.health_id ?? null,
      availableToday: Boolean(product.is_available_today),
      remaining,
      minQty: Math.max(1, Number(product.min_order_qty) || 1),
      maxQty: Math.max(1, Number(product.max_order_qty) || 20),
      featured: Boolean(product.is_featured),
      isNew: Boolean(product.is_new),
      isPopular: Boolean(product.is_popular),
      categoryId: product.category_id ?? null,
      categoryName: product.categories?.name ?? product.category_name ?? null,
      weightGrams: product.weight_grams ? Number(product.weight_grams) : null,
      piecesCount: product.pieces_count ? Number(product.pieces_count) : null,
      imageUrl: cover?.url ?? null,
      imageSrcSet: breadSrcSet(cover?.url) ?? null,
      imageAlt: cover?.alt_text ?? product.name
    };
  };

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <ProductCatalog
      products={products.map(toCardProduct)}
      categories={categories.map((category) => ({ id: category.id, name: category.name, slug: category.slug }))}
      featuredProduct={featuredRow ? toCardProduct(featuredRow) : null}
      filters={{ category: categoryId, q, availability, min: min ? String(min) : "", max: max ? String(max) : "", sort, page }}
      totalCount={count}
      pages={totalPages}
      isSignedIn={Boolean(session)}
      favoriteIds={[...favoriteIds]}
      waitingIds={[...waitingIds]}
    />
  );
}
