import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { validateDiscount } from "@/lib/discount";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().trim().min(1, "کد تخفیف را وارد کنید.").max(40),
  subtotal: z.number().int().min(0),
  items: z.array(
    z.object({
      productId: z.string().min(1),
      qty: z.number().int().min(1).max(99)
    })
  ).min(1, "سبد فروش خالی است.")
});

/** بررسی کد تخفیف روی سبد صندوق حضوری با همان قواعد فروشگاه */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });

  const result = await validateDiscount(
    {
      code: parsed.data.code,
      subtotal: parsed.data.subtotal,
      itemCounts: parsed.data.items,
      customer: { id: "", isVip: true, hasOrderedBefore: false, isNew: true }
    },
    supabase
  );
  return NextResponse.json({
    ok: result.ok,
    message: result.message,
    discount: result.discount,
    discountId: result.discountId ?? null,
    code: result.code ?? parsed.data.code.trim().toUpperCase()
  });
}
