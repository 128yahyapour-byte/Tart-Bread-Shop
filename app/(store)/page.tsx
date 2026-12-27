import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { shopHomeCopy } from "@/lib/shop-content";
import { fallbackCategories, fallbackProducts } from "@/lib/catalog-fallback";
import HomeShop, { type HomeProduct } from "@/components/cart/HomeShop";
import HomeHero from "@/components/store/HomeHero";
import BreadSpotlight from "@/components/store/BreadSpotlight";

export const dynamic = "force-dynamic";

export const metadata = {
  title: shopHomeCopy.metadataTitle,
  description: shopHomeCopy.metadataDescription,
  alternates: { canonical: "/" }
};

const PRODUCT_SELECT =
  "id, name, slug, category_id, short_description, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, is_featured, is_new, is_popular, categories(name), product_images(url, alt_text, is_cover, sort_order)";

function toHomeProduct(product: any): HomeProduct {
  const cover = product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0];
  const remaining = !product.is_available_today
    ? 0
    : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.short_description ?? null,
    price: Number(product.price) || 0,
    availableToday: Boolean(product.is_available_today),
    remaining,
    minQty: Math.max(1, Number(product.min_order_qty) || 1),
    maxQty: Math.max(1, Number(product.max_order_qty) || 20),
    isFeatured: Boolean(product.is_featured),
    isNew: Boolean(product.is_new),
    isPopular: Boolean(product.is_popular),
    categoryId: product.category_id ?? null,
    categoryName: product.categories?.name ?? product.category_name ?? null,
    imageUrl: cover?.url ?? null,
    imageAlt: cover?.alt_text ?? product.name
  };
}

/** صفحهٔ اصلی = فقط ویترین یک فروشگاه نانوایی: منوی محصولات، دسته‌ها و سبد خرید */
export default async function HomePage() {
  const supabase = getSupabaseAdmin();
  let products: any[] = [];
  let categories: { id: string; name: string; slug: string }[] = [];
  let dbError: string | null = null;

  if (supabase) {
    const { data: categoryRows } = await supabase
      .from("categories")
      .select("id, name, slug")
      .eq("is_active", true)
      .order("sort_order");
    categories = categoryRows ?? [];

    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_SELECT)
      .eq("is_active", true)
      .order("is_featured", { ascending: false })
      .order("is_popular", { ascending: false })
      .order("name")
      .limit(60);
    if (error) dbError = error.message;
    else products = data ?? [];
  }
  const loadFailed = Boolean(dbError);
  if (!supabase || dbError) {
    products = fallbackProducts as unknown as any[];
  }
  if (!categories.length) {
    categories = fallbackCategories.map((category) => ({ id: category.id, name: category.name, slug: category.slug }));
  }

  const homeProducts = products.map(toHomeProduct);

  return (
    <div className="mx-auto w-full max-w-5xl sm:px-5 sm:pt-5">
      <div className="bg-tart-surface shadow-[0_18px_60px_rgba(23,19,16,.07)] sm:rounded-[28px]">
        <HomeHero />
        <BreadSpotlight products={homeProducts} />
        <HomeShop
          products={homeProducts}
          categories={categories}
          showMissingConfig={!isSupabaseConfigured() && products.length === 0}
          showLoadError={loadFailed && products.length === 0}
        />
      </div>
    </div>
  );
}
