import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** افزودن تصویر به گالری محصول (تصویر WebP آپلودشده در سرور) */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const url = String(body?.url ?? "").trim();
  if (!url || url.length > 500 || !(url.startsWith("/") || /^https:\/\//i.test(url)) || url.includes("..")) {
    return NextResponse.json({ ok: false, message: "نشانی تصویر معتبر نیست." }, { status: 400 });
  }
  const altRaw = typeof body?.alt === "string" ? body.alt.trim() : "";
  if (altRaw.length > 255) {
    return NextResponse.json({ ok: false, message: "متن جایگزین باید کمتر از ۲۵۵ نویسه باشد." }, { status: 400 });
  }
  const alt = altRaw || null;
  const width = Number.isInteger(body?.width) && body.width > 0 && body.width <= 10000 ? body.width : null;
  const height = Number.isInteger(body?.height) && body.height > 0 && body.height <= 10000 ? body.height : null;

  const [countResult, lastResult] = await Promise.all([
    supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", params.id),
    supabase.from("product_images").select("sort_order").eq("product_id", params.id).order("sort_order", { ascending: false }).limit(1)
  ]);
  if (countResult.error || lastResult.error) {
    return NextResponse.json({ ok: false, message: "خواندن تصاویر محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  const isCover = Boolean(body?.isCover) || (countResult.count ?? 0) === 0;
  const sortOrder = (Number(lastResult.data?.[0]?.sort_order ?? 0) || 0) + 10;
  if (isCover) {
    const { error: uncoverError } = await supabase.from("product_images").update({ is_cover: false }).eq("product_id", params.id);
    if (uncoverError) return NextResponse.json({ ok: false, message: "تنظیم تصویر جلد ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("product_images")
    .insert({
      product_id: params.id,
      url,
      alt_text: alt,
      is_cover: isCover,
      sort_order: sortOrder,
      width,
      height
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, message: "افزودن تصویر ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "add_product_image", "product_image", data.id, null, {
    productId: params.id,
    url,
    alt_text: alt,
    is_cover: isCover,
    sort_order: sortOrder,
    width,
    height
  }, requestMeta(request));
  return NextResponse.json({ ok: true, image: data, message: "تصویر به گالری اضافه شد." });
}
