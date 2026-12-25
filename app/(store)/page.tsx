import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { shopHomeCopy } from "@/lib/shop-content";
import { fallbackProducts } from "@/lib/catalog-fallback";
import HomeShop, { type HomeProduct } from "@/components/cart/HomeShop";
import HomeHero, { type HeroProduct } from "@/components/store/HomeHero";
import HomeStory from "@/components/store/HomeStory";
import { fallbackFaqs, loadActiveFaqsCached, type ContentFaq } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: shopHomeCopy.metadataTitle,
  description: shopHomeCopy.metadataDescription,
  alternates: { canonical: "/" }
};

const PRODUCT_SELECT =
  "id, name, slug, price, health_id, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, is_featured, is_new, is_popular, categories(name), product_images(url, alt_text, is_cover, sort_order)";

function toHomeProduct(product: any): HomeProduct {
  const cover = product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0];
  const remaining = !product.is_available_today
    ? 0
    : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: Number(product.price) || 0,
    availableToday: Boolean(product.is_available_today),
    remaining,
    minQty: Math.max(1, Number(product.min_order_qty) || 1),
    maxQty: Math.max(1, Number(product.max_order_qty) || 20),
    isFeatured: Boolean(product.is_featured),
    isNew: Boolean(product.is_new),
    isPopular: Boolean(product.is_popular),
    imageUrl: cover?.url ?? null,
    imageAlt: cover?.alt_text ?? product.name
  };
}

/** صفحهٔ اصلی = فقط ماژول فروشگاه: محصولات، قیمت، جست‌وجو و سبد خرید */
export default async function HomePage() {
  const supabase = getSupabaseAdmin();
  let products: any[] = [];
  let dbError: string | null = null;

  if (supabase) {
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

  let faqs: ContentFaq[] = [];
  try {
    faqs = (await loadActiveFaqsCached()) ?? fallbackFaqs;
  } catch {
    faqs = fallbackFaqs;
  }

  const homeProducts = products.map(toHomeProduct);
  const heroSource =
    products.find((product: any) => Boolean(product.is_featured) && (product.product_images?.length ?? 0) > 0) ??
    products.find((product: any) => (product.product_images?.length ?? 0) > 0) ??
    null;
  const heroProduct: HeroProduct | null = heroSource
    ? {
        name: heroSource.name,
        slug: heroSource.slug,
        price: Number(heroSource.price) || 0,
        imageUrl: heroSource.product_images?.find((image: any) => image.is_cover)?.url ?? heroSource.product_images?.[0]?.url ?? null,
        imageAlt:
          heroSource.product_images?.find((image: any) => image.is_cover)?.alt_text ??
          heroSource.product_images?.[0]?.alt_text ??
          heroSource.name,
        categoryName: heroSource.categories?.name ?? null
      }
    : null;

  return (
    <>
      <HomeHero product={heroProduct} />
      <HomeShop
        products={homeProducts}
        showMissingConfig={!isSupabaseConfigured() && products.length === 0}
        showLoadError={loadFailed && products.length === 0}
      />
      <HomeStory faqs={faqs.slice(0, 4).map((faq) => ({ id: faq.id, question: faq.question, answer: faq.answer }))} />
    </>
  );
}
