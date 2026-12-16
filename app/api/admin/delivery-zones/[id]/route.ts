import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  if (typeof body?.cashOnDeliveryEnabled !== "boolean") {
    return NextResponse.json({ ok: false, message: "وضعیت پرداخت در محل معتبر نیست." }, { status: 400 });
  }
  const { data: before } = await supabase.from("delivery_zones").select("id, name, cash_on_delivery_enabled").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "محدودهٔ ارسال پیدا نشد." }, { status: 404 });
  const { error } = await supabase.from("delivery_zones").update({ cash_on_delivery_enabled: body.cashOnDeliveryEnabled }).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ مجازبودن پرداخت در محل ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "update_zone_cod", "delivery_zone", params.id, { cash_on_delivery_enabled: before.cash_on_delivery_enabled }, { cash_on_delivery_enabled: body.cashOnDeliveryEnabled }, requestMeta(request));
  return NextResponse.json({ ok: true, message: `تنظیم پرداخت در محل برای «${before.name}» ذخیره شد.` });
}
