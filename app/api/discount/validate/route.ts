import { NextResponse } from "next/server";
import { z } from "zod";
import { validateDiscount } from "@/lib/discount";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().trim().min(1).max(50),
  itemCounts: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  deliveryMethod: z.enum(["pickup", "courier"]).optional(),
  zoneId: z.string().uuid().optional().or(z.literal(""))
});

/** پیش‌نمایش کد تخفیف؛ قیمت و جمع از پایگاه‌داده خوانده می‌شوند، نه از مرورگر. */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "discount-validate", 30, 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد بررسی کد تخفیف زیاد است؛ کمی بعد دوباره تلاش کنید.", discount: 0 }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "ورودی نامعتبر است.", discount: 0 }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست.", discount: 0 }, { status: 503 });
  const quantities = new Map<string, number>();
  for (const item of parsed.data.itemCounts) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول معتبر نیست.", discount: 0 }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  const { data: products, error } = await supabase
    .from("products")
    .select("id, price, is_active")
    .in("id", [...quantities.keys()]);
  if (error || (products ?? []).length !== quantities.size) {
    return NextResponse.json({ ok: false, message: "یکی از محصولات سبد دیگر موجود نیست.", discount: 0 }, { status: 409 });
  }
  const byId = new Map((products ?? []).map((product) => [product.id, product]));
  let subtotal = 0;
  for (const [id, qty] of quantities) {
    const product = byId.get(id);
    if (!product?.is_active || product.price <= 0) {
      return NextResponse.json({ ok: false, message: "یکی از محصولات سبد قیمت یا موجودی معتبر ندارد.", discount: 0 }, { status: 409 });
    }
    subtotal += product.price * qty;
  }

  const session = await getCustomerSession();
  let customer = null;
  if (session) {
    const { data: row } = await supabase
      .from("customers")
      .select("id, is_vip, total_orders")
      .eq("id", session.customer.id)
      .maybeSingle();
    if (row) {
      customer = {
        id: row.id,
        isVip: row.is_vip,
        hasOrderedBefore: (row.total_orders ?? 0) > 0,
        isNew: (row.total_orders ?? 0) === 0
      };
    }
  }

  const result = await validateDiscount({
    code: parsed.data.code,
    subtotal,
    itemCounts: [...quantities].map(([productId, qty]) => ({ productId, qty })),
    customer,
    delivery: {
      method: parsed.data.deliveryMethod ?? null,
      zoneId: parsed.data.zoneId || null
    }
  }, supabase);
  return NextResponse.json({ ...result, subtotal }, { status: result.ok ? 200 : 409, headers: { "Cache-Control": "no-store" } });
}
