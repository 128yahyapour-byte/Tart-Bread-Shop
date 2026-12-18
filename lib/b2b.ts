import { tehranToday } from "@/lib/admin/tehran";
import {
  BAKERY_STOCK_LABELS,
  loadBakeries,
  productStockState,
  type Bakery,
  type BakeryProductState
} from "@/lib/bakeries";
import { type B2BBuyerStatus } from "@/lib/b2b-shared";
import { wholesaleMinOrderFor, wholesaleTiersFor, type WholesalePriceTier } from "@/lib/wholesale-pricing";
import type { DbClient } from "@/lib/db-client";

export type B2BBuyerRecord = {
  id: string;
  customer_id: string;
  business_name: string;
  business_type: string;
  license_number: string;
  phone: string;
  address: string;
  status: B2BBuyerStatus;
};

export type B2BCatalogProduct = {
  key: string;
  bakerySlug: string;
  bakeryName: string;
  bread: string;
  name: string;
  wholesalePrice: number;
  wholesaleTiers: WholesalePriceTier[];
  available: number;
  stockState: BakeryProductState;
  stockLabel: string;
};

export type B2BCatalogBakery = {
  slug: string;
  name: string;
  neighborhood: string;
  minOrder: number;
  products: B2BCatalogProduct[];
};

export type B2BRecentOrder = {
  id: string;
  tracking_code: string;
  status: string;
  total: number;
  delivery_method: string;
  delivery_date: string;
  created_at: string;
};

export function b2bItemKey(bakerySlug: string, productName: string): string {
  return `${bakerySlug}::${productName}`;
}

/** خریدار عمدهٔ مشتری جاری یا null (اگر جدول هنوز ساخته نشده باشد، null) */
export async function getB2BBuyer(supabase: DbClient, customerId: string): Promise<B2BBuyerRecord | null> {
  const { data, error } = await supabase
    .from("b2b_buyers")
    .select("id, customer_id, business_name, business_type, license_number, phone, address, status")
    .eq("customer_id", customerId)
    .maybeSingle();
  if (error || !data) return null;
  return data as B2BBuyerRecord;
}

/** رزرو سفارش‌های فعال همان روز برای هر محصول نانوایی */
export async function loadB2BReservedQuantities(
  supabase: DbClient,
  deliveryDate: string
): Promise<Map<string, number>> {
  const reserved = new Map<string, number>();
  const { data: orders, error: ordersError } = await supabase
    .from("b2b_orders")
    .select("id")
    .eq("delivery_date", deliveryDate)
    .neq("status", "cancelled")
    .neq("status", "rejected");
  if (ordersError) throw new Error("خواندن سفارش‌های عمدهٔ این روز انجام نشد؛ دوباره تلاش کنید.");

  const orderIds = (orders ?? []).map((order: any) => order.id).filter(Boolean);
  if (!orderIds.length) return reserved;

  const { data: items, error: itemsError } = await supabase
    .from("b2b_order_items")
    .select("bakery_slug, product_name, quantity")
    .in("order_id", orderIds);
  if (itemsError) throw new Error("خواندن اقلام سفارش‌های عمده انجام نشد؛ دوباره تلاش کنید.");

  for (const item of items ?? []) {
    const key = b2bItemKey(String(item.bakery_slug), String(item.product_name));
    reserved.set(key, (reserved.get(key) ?? 0) + Math.max(0, Number(item.quantity) || 0));
  }
  return reserved;
}

/** موجودی قابل سفارش عمدهٔ یک محصول با کم کردن رزرو سفارش‌های فعال همان روز */
export function b2bAvailableStock(
  product: { stock: number; wholesaleCapacity: number },
  reserved: number
): number {
  const stock = Math.max(0, Number(product.stock) || 0);
  const capacity = Number(product.wholesaleCapacity) > 0 ? Number(product.wholesaleCapacity) : stock;
  return Math.max(0, Math.min(stock, capacity) - Math.max(0, reserved));
}

/** فهرست نانوایی‌ها و محصولات B2B با موجودی تازهٔ امروز */
export async function loadB2BCatalog(
  supabase: DbClient,
  today = tehranToday()
): Promise<B2BCatalogBakery[]> {
  const bakeries = await loadBakeries();
  let reserved = new Map<string, number>();
  try {
    reserved = await loadB2BReservedQuantities(supabase, today);
  } catch {
    // اگر جدول سفارش‌های عمده هنوز آماده نباشد، فقط موجودی فایل نشان داده می‌شود.
  }

  return bakeries
    .map((bakery: Bakery) => ({
      slug: bakery.slug,
      name: bakery.name,
      neighborhood: bakery.neighborhood,
      minOrder: wholesaleMinOrderFor(bakery),
      products: bakery.products
        .map((product) => {
          const key = b2bItemKey(bakery.slug, product.name);
          const available = b2bAvailableStock(product, reserved.get(key) ?? 0);
          const state = productStockState({ stock: available, wholesaleCapacity: product.wholesaleCapacity });
          return {
            key,
            bakerySlug: bakery.slug,
            bakeryName: bakery.name,
            bread: product.bread,
            name: product.name,
            wholesalePrice: product.wholesalePrice,
            wholesaleTiers: wholesaleTiersFor(product),
            available,
            stockState: state,
            stockLabel: BAKERY_STOCK_LABELS[state]
          };
        })
        .filter((product) => product.wholesalePrice > 0)
    }))
    .filter((bakery) => bakery.products.length > 0);
}

/** سفارش‌های عمدهٔ اخیر خریدار برای نمایش کد پیگیری و وضعیت */
export async function loadRecentB2BOrders(
  supabase: DbClient,
  customerId: string,
  limit = 5
): Promise<B2BRecentOrder[]> {
  const { data, error } = await supabase
    .from("b2b_orders")
    .select("id, tracking_code, status, total, delivery_method, delivery_date, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return data as B2BRecentOrder[];
}
