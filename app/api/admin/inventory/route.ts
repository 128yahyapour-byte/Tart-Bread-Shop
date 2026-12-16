import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const updateSchema = z.object({
  productId: z.string().uuid(),
  dailyStock: z.number().int().min(0)
});

export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ محصول یا برنامهٔ تولید معتبر نیست." }, { status: 400 });
  }

  const { productId, dailyStock } = parsed.data;
  const { data: before, error: readError } = await supabase
    .from("products")
    .select("id, daily_stock")
    .eq("id", productId)
    .eq("is_active", true)
    .maybeSingle();
  if (readError) return NextResponse.json({ ok: false, message: "خواندن برنامهٔ تولید انجام نشد." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "محصول فعال پیدا نشد." }, { status: 404 });

  const { data: updated, error } = await supabase
    .from("products")
    .update({ daily_stock: dailyStock })
    .eq("id", productId)
    .eq("is_active", true)
    .select("id, daily_stock")
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ برنامهٔ تولید انجام نشد." }, { status: 503 });
  if (!updated) return NextResponse.json({ ok: false, message: "محصول فعال پیدا نشد." }, { status: 404 });

  await logAdminAction(guard.admin.id, "update_daily_stock", "product", productId, before, { daily_stock: updated.daily_stock }, requestMeta(request));
  return NextResponse.json({ ok: true, dailyStock: updated.daily_stock, message: "برنامهٔ تولید به‌روز شد." }, { headers: { "Cache-Control": "private, no-store" } });
}
