import { getSupabaseAdmin } from "@/lib/supabase/server";

export type B2BWholesaleOrderItem = {
  bakery_slug: string;
  bakery_name: string;
  product_name: string;
  quantity: number;
  wholesale_price: number;
  line_total: number;
  tier_min_qty: number | null;
};

export type B2BWholesaleOrder = {
  id: string;
  tracking_code: string;
  customer_id: string;
  business_name: string;
  contact_phone: string;
  delivery_method: string;
  delivery_address: string | null;
  delivery_date: string;
  status: string;
  subtotal: number;
  total: number;
  created_at: string;
  delivery_window_id: string | null;
  delivery_window_label: string | null;
  delivery_window_start: string | null;
  delivery_window_end: string | null;
  delivery_zone_id: string | null;
  delivery_zone_name: string | null;
  capacity_reserved: number;
  items: B2BWholesaleOrderItem[];
};

/** جزئیات یک سفارش عمده با کد پیگیری (سفارش، اقلام، پلکان قیمت و بازهٔ ارسال) */
export async function loadWholesaleOrder(trackingCode: string): Promise<B2BWholesaleOrder | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const code = trackingCode.trim().toUpperCase();
  if (!/^B2B-[A-Z0-9]{4,12}$/.test(code)) return null;

  const { data: order, error } = await supabase
    .from("b2b_orders")
    .select(
      "id, tracking_code, customer_id, business_name, contact_phone, delivery_method, delivery_address, delivery_date, status, subtotal, total, created_at, delivery_window_id, delivery_window_label, delivery_window_start, delivery_window_end, delivery_zone_id, delivery_zone_name, capacity_reserved"
    )
    .eq("tracking_code", code)
    .maybeSingle();
  if (error || !order) return null;

  const { data: items } = await supabase
    .from("b2b_order_items")
    .select("bakery_slug, bakery_name, product_name, quantity, wholesale_price, line_total, tier_min_qty")
    .eq("order_id", order.id)
    .order("bakery_name")
    .order("product_name");

  const rows = (items ?? []) as B2BWholesaleOrderItem[];
  return {
    ...(order as Omit<B2BWholesaleOrder, "items">),
    items: rows.map((item) => ({
      ...item,
      quantity: Number(item.quantity) || 0,
      wholesale_price: Number(item.wholesale_price) || 0,
      line_total: Number(item.line_total) || 0,
      tier_min_qty: item.tier_min_qty === null || item.tier_min_qty === undefined ? null : Number(item.tier_min_qty) || 1
    }))
  };
}
