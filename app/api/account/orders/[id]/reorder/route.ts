import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const orderIdSchema = z.string().uuid();

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsedId = orderIdSchema.safeParse(params.id);
  if (!parsedId.success) return NextResponse.json({ ok: false, message: "سفارش معتبر نیست." }, { status: 400 });

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", parsedId.data)
    .eq("customer_id", session.customer.id)
    .maybeSingle();
  if (orderError) return NextResponse.json({ ok: false, message: "خواندن سفارش ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });
  if (!order) return NextResponse.json({ ok: false, message: "سفارش در حساب شما پیدا نشد." }, { status: 404 });

  const { data: pastItems, error: itemsError } = await supabase
    .from("order_items")
    .select("product_id, product_name, quantity")
    .eq("order_id", order.id);
  if (itemsError) return NextResponse.json({ ok: false, message: "خواندن اقلام سفارش ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });

  const unavailable: { name: string; quantity: number; reason: string }[] = [];
  const adjusted: { name: string; message: string }[] = [];
  const requestedByProduct = new Map<string, { name: string; quantity: number }>();
  for (const item of pastItems ?? []) {
    const quantity = Math.max(1, Number(item.quantity) || 1);
    if (!item.product_id) {
      unavailable.push({ name: item.product_name, quantity, reason: "این محصول دیگر در فهرست فروش نیست." });
      continue;
    }
    const current = requestedByProduct.get(item.product_id);
    if (current) current.quantity += quantity;
    else requestedByProduct.set(item.product_id, { name: item.product_name, quantity });
  }

  const productIds = [...requestedByProduct.keys()];
  const { data: products, error: productsError } = productIds.length
    ? await supabase
        .from("products")
        .select("id, name, slug, price, min_order_qty, max_order_qty, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date")
        .in("id", productIds)
    : { data: [], error: null };
  if (productsError) return NextResponse.json({ ok: false, message: "بررسی قیمت و موجودی ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });

  const { data: images } = productIds.length
    ? await supabase
        .from("product_images")
        .select("product_id, url, is_cover, sort_order")
        .in("product_id", productIds)
        .order("sort_order")
    : { data: [] };
  const productById = new Map<string, any>((products ?? []).map((product) => [product.id, product]));
  const imageByProduct = new Map<string, string>();
  for (const image of images ?? []) {
    if (!imageByProduct.has(image.product_id) || image.is_cover) imageByProduct.set(image.product_id, image.url);
  }

  const cartItems: any[] = [];
  for (const [productId, requested] of requestedByProduct) {
    const product = productById.get(productId);
    if (!product) {
      unavailable.push({ name: requested.name, quantity: requested.quantity, reason: "این محصول دیگر در فهرست فروش نیست." });
      continue;
    }
    if (!product.is_active) {
      unavailable.push({ name: product.name, quantity: requested.quantity, reason: "این محصول غیرفعال شده است." });
      continue;
    }
    if (!product.is_available_today) {
      unavailable.push({ name: product.name, quantity: requested.quantity, reason: "این محصول امروز عرضه نمی‌شود." });
      continue;
    }

    const price = Number(product.price ?? 0);
    if (price <= 0) {
      unavailable.push({ name: product.name, quantity: requested.quantity, reason: "قیمت فعلی برای سفارش آنلاین ثبت نشده است." });
      continue;
    }

    const remaining = dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
    if (remaining === 0) {
      unavailable.push({ name: product.name, quantity: requested.quantity, reason: "موجودی امروز تمام شده است." });
      continue;
    }

    const maxOrderQty = Math.max(1, Math.min(99, Number(product.max_order_qty ?? 20)));
    const minOrderQty = Math.max(1, Number(product.min_order_qty ?? 1));
    const maxAvailable = Math.min(maxOrderQty, remaining < 0 ? maxOrderQty : remaining);
    if (minOrderQty > maxAvailable) {
      unavailable.push({
        name: product.name,
        quantity: requested.quantity,
        reason: remaining >= 0 && remaining < minOrderQty ? "موجودی امروز برای حداقل تعداد سفارش کافی نیست." : "حداقل تعداد از سقف سفارش فعلی بیشتر است."
      });
      continue;
    }

    const quantity = Math.min(Math.max(requested.quantity, minOrderQty), maxAvailable);
    cartItems.push({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price,
      qty: quantity,
      maxQty: maxAvailable,
      remaining,
      image: imageByProduct.get(product.id) ?? null
    });

    if (quantity > requested.quantity) {
      adjusted.push({ name: product.name, message: `حداقل سفارش فعلی ${minOrderQty.toLocaleString("fa-IR")} عدد است؛ این تعداد افزوده شد.` });
    }
    if (quantity < requested.quantity) {
      const reason = remaining >= 0 && quantity === remaining
        ? `فقط ${quantity.toLocaleString("fa-IR")} عدد موجود بود.`
        : `سقف سفارش فعلی ${quantity.toLocaleString("fa-IR")} عدد است.`;
      unavailable.push({ name: product.name, quantity: requested.quantity - quantity, reason });
    }
  }

  return NextResponse.json({ ok: true, items: cartItems, unavailable, adjusted });
}
