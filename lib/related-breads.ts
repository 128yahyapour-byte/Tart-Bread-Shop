import type { DbClient } from "@/lib/db-client";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";

export interface RelatedBread {
  id: string;
  slug: string;
  name: string;
  weightGrams: number | null;
  price: number;
  image: string | null;
  minQty: number;
  maxQty: number;
  remaining: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRODUCT_SELECT = "id, slug, name, weight_grams, price, category_id, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, is_featured, sold_count, product_images(url, alt_text, is_cover, sort_order)";
const RECENT_ORDERS_LIMIT = 800;
const CHUNK_SIZE = 100;

function sanitizeIds(values: unknown, max: number): string[] {
  const list = Array.isArray(values) ? values : [];
  const result: string[] = [];
  for (const value of list) {
    if (typeof value !== "string") continue;
    const id = value.trim();
    if (!UUID_PATTERN.test(id) || result.includes(id)) continue;
    result.push(id);
    if (result.length >= max) break;
  }
  return result;
}

function toSellableBread(product: any, today: string): RelatedBread | null {
  if (!product || !product.is_active || !product.is_available_today) return null;
  const minQty = Math.max(1, Number(product.min_order_qty) || 1);
  const maxQty = Math.max(minQty, Number(product.max_order_qty) || 20);
  const remaining = dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product, today));
  if (remaining === 0) return null;
  if (remaining > 0 && remaining < minQty) return null;
  const images = Array.isArray(product.product_images) ? product.product_images : [];
  const sorted = [...images].sort((a, b) => Number(a?.sort_order ?? 0) - Number(b?.sort_order ?? 0));
  const cover = sorted.find((image) => image?.is_cover) ?? sorted[0];
  return {
    id: String(product.id),
    slug: String(product.slug),
    name: String(product.name),
    weightGrams: product.weight_grams ? Number(product.weight_grams) : null,
    price: Number(product.price) || 0,
    image: typeof cover?.url === "string" ? cover.url : null,
    minQty,
    maxQty,
    remaining: remaining < 0 ? 99 : remaining
  };
}

async function fetchProductsByIds(supabase: DbClient, ids: string[]): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  if (!ids.length) return map;
  const { data, error } = await supabase.from("products").select(PRODUCT_SELECT).in("id", ids);
  if (error) return map;
  for (const product of data ?? []) {
    if (product?.id) map.set(String(product.id), product);
  }
  return map;
}

/**
 * «همراه با این نان»: نان‌هایی که بیشتر از همه در سفارش‌های واقعی (به‌جز لغوشده
 * و مرجوعی) همراه نان‌های داده‌شده خریداری شده‌اند. اگر دادهٔ خرید همراه کافی
 * نبود، از نان‌های فعال و قابل‌سفارش همان دسته پر می‌شود؛ نتیجه حداکثر `limit`
 * نان است و اقلام سبد/خود نان‌ها تکرار نمی‌شوند.
 */
export async function getRelatedBreads(
  supabase: DbClient,
  seedIds: string[],
  excludeIds: string[] = [],
  limit = 3
): Promise<RelatedBread[]> {
  try {
    const seeds = sanitizeIds(seedIds, 30);
    if (!seeds.length || limit <= 0) return [];
    const excluded = new Set<string>([...seeds, ...sanitizeIds(excludeIds, 50)]);
    const today = tehranToday();
    const chosen: RelatedBread[] = [];
    const seen = new Set<string>(excluded);
    const seedSet = new Set(seeds);

    /* خریدهای همراه از سفارش‌های اخیر و بدون وضعیت لغو/مرجوع */
    const scores = new Map<string, number>();
    const { data: orders, error: ordersError } = await supabase
      .from("orders")
      .select("id")
      .not("status", "in", "(cancelled,returned)")
      .order("created_at", { ascending: false })
      .limit(RECENT_ORDERS_LIMIT);
    if (!ordersError && (orders ?? []).length) {
      const orderIds = [...new Set((orders ?? []).map((order: any) => order?.id).filter(Boolean))] as string[];
      const matchingOrders = new Set<string>();
      const itemsByOrder = new Map<string, string[]>();
      for (let index = 0; index < orderIds.length; index += CHUNK_SIZE) {
        const chunk = orderIds.slice(index, index + CHUNK_SIZE);
        let from = 0;
        while (true) {
          const { data: items, error: itemsError } = await supabase
            .from("order_items")
            .select("order_id, product_id")
            .in("order_id", chunk)
            .order("id", { ascending: true })
            .range(from, from + 999);
          if (itemsError) break;
          const page = items ?? [];
          for (const item of page) {
            const orderId = item?.order_id;
            const productId = item?.product_id;
            if (!orderId || !productId) continue;
            const list = itemsByOrder.get(orderId) ?? [];
            list.push(String(productId));
            itemsByOrder.set(orderId, list);
            if (seedSet.has(String(productId))) matchingOrders.add(orderId);
          }
          if (page.length < 1000) break;
          from += 1000;
        }
      }
      for (const [orderId, productIds] of itemsByOrder) {
        if (!matchingOrders.has(orderId)) continue;
        const seedOverlap = new Set(productIds.filter((id) => seedSet.has(id))).size || 1;
        for (const productId of new Set(productIds)) {
          if (excluded.has(productId) || seedSet.has(productId)) continue;
          scores.set(productId, (scores.get(productId) ?? 0) + seedOverlap);
        }
      }
    }

    const rankedIds = [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .slice(0, 24);
    if (rankedIds.length) {
      const products = await fetchProductsByIds(supabase, rankedIds);
      for (const id of rankedIds) {
        const bread = toSellableBread(products.get(id), today);
        if (!bread || seen.has(bread.id)) continue;
        seen.add(bread.id);
        chosen.push(bread);
        if (chosen.length >= limit) break;
      }
    }

    /* دادهٔ خرید همراه کافی نبود: نان‌های قابل‌سفارش همان دسته */
    if (chosen.length < limit) {
      const { data: seedProducts } = await supabase.from("products").select("id, category_id").in("id", seeds);
      const categoryIds = [...new Set((seedProducts ?? []).map((product: any) => product?.category_id).filter(Boolean))] as string[];
      if (categoryIds.length) {
        const { data: categoryProducts } = await supabase
          .from("products")
          .select(PRODUCT_SELECT)
          .eq("is_active", true)
          .in("category_id", categoryIds)
          .limit(60);
        const ordered = [...(categoryProducts ?? [])].sort((a, b) =>
          Number(Boolean(b?.is_featured)) - Number(Boolean(a?.is_featured)) ||
          (Number(b?.sold_count) || 0) - (Number(a?.sold_count) || 0)
        );
        for (const product of ordered) {
          const bread = toSellableBread(product, today);
          if (!bread || seen.has(bread.id)) continue;
          seen.add(bread.id);
          chosen.push(bread);
          if (chosen.length >= limit) break;
        }
      }
    }

    return chosen;
  } catch {
    return [];
  }
}
