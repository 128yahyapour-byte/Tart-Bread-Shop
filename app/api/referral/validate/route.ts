import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { normalizeReferralCode } from "@/lib/referrals";
import { formatToman } from "@/lib/money";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().trim().min(1).max(30),
  itemCounts: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  phone: z.string().trim().max(20).optional().or(z.literal(""))
});

/** بررسی کد معرف دوستان در تسویه؛ اعتبار و تخفیف از پایگاه‌داده خوانده می‌شود. */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "referral-validate", 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد بررسی کد معرف زیاد است؛ کمی بعد دوباره تلاش کنید.", discount: 0 },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "کد معرف یا سبد خرید معتبر نیست.", discount: 0 },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌داده متصل نیست.", discount: 0 },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const quantities = new Map<string, number>();
  for (const item of parsed.data.itemCounts) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) {
      return NextResponse.json(
        { ok: false, message: "تعداد محصول معتبر نیست.", discount: 0 },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    quantities.set(item.productId, qty);
  }

  const { data: products, error } = await supabase
    .from("products")
    .select("id, price, is_active")
    .in("id", [...quantities.keys()]);
  if (error || (products ?? []).length !== quantities.size) {
    return NextResponse.json(
      { ok: false, message: "یکی از محصولات سبد دیگر موجود نیست.", discount: 0 },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  const byId = new Map<string, any>((products ?? []).map((product) => [product.id, product]));
  let subtotal = 0;
  for (const [id, qty] of quantities) {
    const product = byId.get(id);
    if (!product?.is_active || Number(product.price) <= 0) {
      return NextResponse.json(
        { ok: false, message: "یکی از محصولات سبد قیمت یا موجودی معتبر ندارد.", discount: 0 },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    subtotal += Number(product.price) * qty;
  }

  const session = await getCustomerSession();
  let phone: string | null = null;
  if (!session) {
    const normalized = normalizePhone(parsed.data.phone ?? "");
    if (!isValidPhone(normalized)) {
      return NextResponse.json(
        {
          ok: false,
          message: "برای بررسی کد معرف، شمارهٔ موبایل معتبر را در گام اطلاعات تماس وارد کنید.",
          discount: 0
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    phone = normalized;
  }

  const code = normalizeReferralCode(parsed.data.code);
  const { data: preview, error: previewError } = await supabase.rpc("preview_referral_code", {
    p_code: code,
    p_customer_id: session?.customer.id ?? null,
    p_phone: phone,
    p_subtotal: subtotal
  });
  if (previewError) {
    return NextResponse.json(
      { ok: false, message: "بررسی کد معرف انجام نشد؛ دوباره تلاش کنید.", discount: 0 },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = preview ?? { ok: false, message: "کد معرف معتبر نیست.", discount: 0 };
  if (result.ok) {
    result.message = `کد معرف «${result.code}» پذیرفته شد؛ ${formatToman(Number(result.discount ?? 0), false)} تومان تخفیف روی اولین سفارش.`;
  }
  return NextResponse.json(result, {
    status: result.ok ? 200 : 409,
    headers: { "Cache-Control": "no-store" }
  });
}
