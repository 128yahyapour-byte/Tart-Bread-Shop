import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { validateDiscount } from "@/lib/discount";
import { LOYALTY_TOMAN_PER_POINT } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  referralCode: z.string().trim().max(30).optional().or(z.literal("")),
  pointsToRedeem: z.number().int().min(0).max(2147483647),
  deliveryMethod: z.enum(["pickup", "courier"]).optional(),
  zoneId: z.string().uuid().optional().or(z.literal(""))
});

export async function POST(request: Request) {
  const limit = checkRateLimit(request, "loyalty-quote", 30, 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "درخواست‌های امتیاز زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } });

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای استفاده از امتیاز وارد حساب خود شوید." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "سبد یا تعداد امتیاز معتبر نیست." }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const quantities = new Map<string, number>();
  for (const item of parsed.data.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول معتبر نیست." }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  const [{ data: products, error: productsError }, { data: customer, error: customerError }] = await Promise.all([
    supabase.from("products").select("id, price, is_active").in("id", [...quantities.keys()]),
    supabase.from("customers").select("id, is_vip, total_orders, loyalty_points_balance").eq("id", session.customer.id).maybeSingle()
  ]);
  if (productsError || (products ?? []).length !== quantities.size) {
    return NextResponse.json({ ok: false, message: "یکی از محصولات سبد دیگر در دسترس نیست." }, { status: 409 });
  }
  if (customerError || !customer) return NextResponse.json({ ok: false, message: "حساب مشتری در دسترس نیست." }, { status: 503 });

  const productsById = new Map((products ?? []).map((product) => [product.id, product]));
  let subtotal = 0;
  for (const [productId, qty] of quantities) {
    const product = productsById.get(productId);
    if (!product?.is_active || Number(product.price) <= 0) {
      return NextResponse.json({ ok: false, message: "یکی از محصولات سبد قیمت یا موجودی معتبر ندارد." }, { status: 409 });
    }
    subtotal += Number(product.price) * qty;
  }

  let promoDiscount = 0;
  if (parsed.data.discountCode) {
    const discount = await validateDiscount({
      code: parsed.data.discountCode,
      subtotal,
      itemCounts: [...quantities].map(([productId, qty]) => ({ productId, qty })),
      customer: {
        id: customer.id,
        isVip: Boolean(customer.is_vip),
        hasOrderedBefore: (customer.total_orders ?? 0) > 0,
        isNew: (customer.total_orders ?? 0) === 0
      },
      delivery: {
        method: parsed.data.deliveryMethod ?? null,
        zoneId: parsed.data.zoneId || null
      }
    }, supabase);
    if (discount.ok) promoDiscount = discount.discount;
  }

  const pointsBalance = Number(customer.loyalty_points_balance ?? 0);
  let referralDiscount = 0;
  if (parsed.data.referralCode) {
    const { data: preview, error: previewError } = await supabase.rpc("preview_referral_code", {
      p_code: parsed.data.referralCode,
      p_customer_id: customer.id,
      p_phone: null,
      p_subtotal: Math.max(0, subtotal - promoDiscount)
    });
    if (!previewError && preview?.ok) {
      referralDiscount = Number(preview.discount ?? 0);
    }
  }
  const maxRedeemablePoints = Math.min(
    pointsBalance,
    Math.floor(Math.max(0, subtotal - promoDiscount - referralDiscount) / LOYALTY_TOMAN_PER_POINT)
  );
  if (parsed.data.pointsToRedeem > maxRedeemablePoints) {
    return NextResponse.json({
      ok: false,
      message: "امتیاز انتخاب‌شده از موجودی یا مبلغ قابل‌استفاده بیشتر است.",
      maxRedeemablePoints
    }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({
    ok: true,
    subtotal,
    promoDiscount,
    referralDiscount,
    pointsBalance,
    maxRedeemablePoints,
    pointsToRedeem: parsed.data.pointsToRedeem,
    pointsDiscount: parsed.data.pointsToRedeem * LOYALTY_TOMAN_PER_POINT
  }, { headers: { "Cache-Control": "no-store" } });
}
