import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession, slideCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).max(100)
});

export async function GET() {
  /* این مسیر در هر بار باز شدن فروشگاه صدا زده می‌شود؛ جای مناسبی برای تمدید لغزان نشست مشتری است */
  await slideCustomerSession().catch(() => null);
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  if (!session || !supabase) return NextResponse.json({ ok: false }, { status: 401 });

  const { data: saved, error } = await supabase
    .from("customer_cart_items")
    .select("product_id, quantity")
    .eq("customer_id", session.customer.id);
  if (error) return NextResponse.json({ ok: false }, { status: 503 });

  const ids = (saved ?? []).map((item) => item.product_id);
  if (!ids.length) return NextResponse.json({ ok: true, accountId: session.customer.id, items: [] });

  const [{ data: products }, { data: images }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, slug, price, max_order_qty, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date")
      .in("id", ids),
    supabase.from("product_images").select("product_id, url, is_cover, sort_order").in("product_id", ids).order("sort_order")
  ]);
  const byId = new Map<string, any>((products ?? []).map((product) => [product.id, product]));
  const byImage = new Map<string, string>();
  for (const image of images ?? []) {
    if (!byImage.has(image.product_id) || image.is_cover) byImage.set(image.product_id, image.url);
  }
  const items = (saved ?? []).flatMap((entry) => {
    const product = byId.get(entry.product_id);
    if (!product?.is_active) return [];
    const remaining = !product.is_available_today
      ? 0
      : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
    const maxQty = Math.max(1, Math.min(product.max_order_qty ?? 20, remaining < 0 ? product.max_order_qty ?? 20 : remaining));
    return [{
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      qty: Math.min(entry.quantity, maxQty),
      maxQty,
      remaining,
      image: byImage.get(product.id) ?? null
    }];
  });
  return NextResponse.json({ ok: true, accountId: session.customer.id, items });
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  if (!session || !supabase) return NextResponse.json({ ok: false }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "سبد خرید نامعتبر است." }, { status: 400 });

  const quantities = new Map<string, number>();
  for (const item of parsed.data.items) {
    quantities.set(item.productId, Math.min(99, (quantities.get(item.productId) ?? 0) + item.qty));
  }
  const ids = [...quantities.keys()];
  if (!ids.length) {
    const { error } = await supabase.from("customer_cart_items").delete().eq("customer_id", session.customer.id);
    if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ سبد انجام نشد." }, { status: 503 });
    return NextResponse.json({ ok: true });
  }

  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, max_order_qty, is_active")
    .in("id", ids);
  if (productError) return NextResponse.json({ ok: false, message: "ذخیرهٔ سبد انجام نشد." }, { status: 503 });

  const activeProducts = new Map<string, any>((products ?? []).filter((product) => product.is_active).map((product) => [product.id, product]));
  const rows = ids.flatMap((productId) => {
    const product = activeProducts.get(productId);
    if (!product) return [];
    return [{
      customer_id: session.customer.id,
      product_id: productId,
      quantity: Math.min(quantities.get(productId) ?? 1, product.max_order_qty ?? 20),
      updated_at: new Date().toISOString()
    }];
  });
  const { error: upsertError } = rows.length
    ? await supabase.from("customer_cart_items").upsert(rows, { onConflict: "customer_id,product_id" })
    : { error: null };
  if (upsertError) return NextResponse.json({ ok: false, message: "ذخیرهٔ سبد انجام نشد." }, { status: 503 });

  const keep = new Set(rows.map((row) => row.product_id));
  const { data: existing } = await supabase.from("customer_cart_items").select("product_id").eq("customer_id", session.customer.id);
  const staleIds = (existing ?? []).map((item) => item.product_id).filter((productId) => !keep.has(productId));
  if (staleIds.length) {
    await supabase.from("customer_cart_items").delete().eq("customer_id", session.customer.id).in("product_id", staleIds);
  }

  return NextResponse.json({ ok: true });
}
