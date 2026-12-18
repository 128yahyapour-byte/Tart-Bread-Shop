import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** بازگردانی محصول غیرفعال‌شده (فعال‌سازی دوباره بدون دست‌زدن به سفارش‌ها و عکس‌ها) */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase.from("products").select("id, name, is_active").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "محصول پیدا نشد." }, { status: 404 });
  if (before.is_active) return NextResponse.json({ ok: false, message: "این محصول از قبل فعال است." }, { status: 409 });

  const { data: updated, error } = await supabase
    .from("products")
    .update({ is_active: true })
    .eq("id", params.id)
    .eq("is_active", false)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: "بازگردانی محصول ناموفق بود: " + error.message }, { status: 500 });
  if (!updated) return NextResponse.json({ ok: false, message: "وضعیت محصول هم‌زمان تغییر کرده است؛ صفحه را تازه کنید." }, { status: 409 });

  await logAdminAction(guard.admin.id, "restore_product", "product", params.id, { is_active: false }, { is_active: true }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "محصول دوباره فعال شد." });
}
