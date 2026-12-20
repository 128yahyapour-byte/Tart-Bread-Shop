import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { buildCartQuote } from "@/lib/cart-quote";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  referralCode: z.string().trim().max(30).optional().or(z.literal("")),
  pointsToRedeem: z.number().int().min(0).max(2147483647),
  walletToUse: z.number().int().min(0).max(2147483647).optional().default(0),
  deliveryMethod: z.enum(["pickup", "courier"]).optional(),
  zoneId: z.string().uuid().optional().or(z.literal(""))
});

export async function POST(request: Request) {
  const limit = checkRateLimit(request, "loyalty-quote", 30, 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "درخواست‌های امتیاز زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "سبد یا تعداد امتیاز معتبر نیست." }, { status: 400 });

  const result = await buildCartQuote({
    ...parsed.data,
    zoneId: parsed.data.zoneId || undefined
  }, { requireSession: true });
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        message: result.message,
        ...(typeof result.maxRedeemablePoints === "number"
          ? { maxRedeemablePoints: result.maxRedeemablePoints }
          : {}),
        ...(typeof result.maxWalletUse === "number" ? { maxWalletUse: result.maxWalletUse } : {})
      },
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(result.data, { headers: { "Cache-Control": "no-store" } });
}
