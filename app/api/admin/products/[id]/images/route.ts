import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** افزودن تصویر به گالری محصول */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const url = String(body?.url ?? "").trim();
  if (!url) return NextResponse.json({ ok: false, message: "نشانی تصویر لازم است." }, { status: 400 });

  const { count } = await supabase
    .from("product_images")
    .select("id", { count: "exact", head: true })
    .eq("product_id", params.id);

  const { data, error } = await supabase
    .from("product_images")
    .insert({
      product_id: params.id,
      url,
      alt_text: String(body?.alt ?? "").slice(0, 255) || null,
      is_cover: Boolean(body?.isCover) || (count ?? 0) === 0
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, message: "افزودن تصویر ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "add_product_image", "product_image", data.id, null, { url }, requestMeta(request));
  return NextResponse.json({ ok: true, image: data, message: "تصویر اضافه شد." });
}
