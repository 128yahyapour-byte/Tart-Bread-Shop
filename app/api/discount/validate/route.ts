import { NextResponse } from "next/server";
import { z } from "zod";
import { buildCartQuote } from "@/lib/cart-quote";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().trim().min(1).max(50),
  itemCounts: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  deliveryMethod: z.enum(["pickup", "courier"]).optional(),
  zoneId: z.string().uuid().optional().or(z.literal(""))
});

/** اعتبارسنجی کد تخفیف با قواعد سرور (شامل تخفیف خودکار و روی‌هم‌افتادن کدها). */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "discount-validate", 30, 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد بررسی کد تخفیف زیاد است؛ کمی بعد دوباره تلاش کنید.", discount: 0 }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "ورودی نامعتبر است.", discount: 0 }, { status: 400 });
  }

  const result = await buildCartQuote({
    items: parsed.data.itemCounts,
    discountCode: parsed.data.code,
    pointsToRedeem: 0,
    deliveryMethod: parsed.data.deliveryMethod,
    zoneId: parsed.data.zoneId || undefined
  });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, message: result.message, discount: 0 },
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const data = result.data;
  if (data.requestedFailed) {
    return NextResponse.json(
      {
        ok: false,
        message: data.requestedMessage ?? "کد تخفیف پذیرفته نشد.",
        discount: data.promoDiscount,
        discounts: data.discounts
      },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      message: data.discountMessage ?? "کد تخفیف تأیید شد.",
      discount: data.promoDiscount,
      discounts: data.discounts,
      code: parsed.data.code.trim().toUpperCase()
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
