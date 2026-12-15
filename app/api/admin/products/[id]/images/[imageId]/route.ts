import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** تنظیم تصویر جلد */
export async function PATCH(request: Request, { params }: { params: { id: string; imageId: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  await supabase.from("product_images").update({ is_cover: false }).eq("product_id", params.id);
  const { error } = await supabase
    .from("product_images")
    .update({ is_cover: true })
    .eq("id", params.imageId)
    .eq("product_id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "تنظیم جلد ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "set_cover_image", "product_image", params.imageId, null, { productId: params.id }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "تصویر جلد شد." });
}

/** حذف تصویر از گالری */
export async function DELETE(request: Request, { params }: { params: { id: string; imageId: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase
    .from("product_images")
    .select("id, url")
    .eq("id", params.imageId)
    .eq("product_id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "تصویر پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("product_images").delete().eq("id", params.imageId);
  if (error) return NextResponse.json({ ok: false, message: "حذف تصویر ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "delete_product_image", "product_image", params.imageId, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "تصویر حذف شد." });
}
