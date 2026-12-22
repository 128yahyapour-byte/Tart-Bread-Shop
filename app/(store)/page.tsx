import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getCustomerSession } from "@/lib/auth/session";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { shopHomeCopy } from "@/lib/shop-content";
import { fallbackProducts } from "@/lib/catalog-fallback";
import HomeShop, { type HomeProduct } from "@/components/cart/HomeShop";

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
  const session = await getCustomerSession();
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

  let previousOrderIds: string[] = [];
  if (session && supabase) {
    const { data: lastOrder } = await supabase
      .from("orders")
      .select("id")
      .eq("customer_id", session.customer.id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastOrder?.id) {
      const { data: orderItems } = await supabase
        .from("order_items")
        .select("product_id")
        .eq("order_id", lastOrder.id);
      previousOrderIds = (orderItems ?? []).map((item: any) => String(item.product_id ?? "")).filter(Boolean);
    }
  }

  return (
    <HomeShop
      products={products.map(toHomeProduct)}
      previousOrderIds={previousOrderIds}
      showMissingConfig={!isSupabaseConfigured() && products.length === 0}
      showLoadError={loadFailed && products.length === 0}
    />
  );
}
