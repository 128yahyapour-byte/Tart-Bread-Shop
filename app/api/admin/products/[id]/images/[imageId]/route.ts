import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { removeFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** تغییر تصویر: متن جایگزین فارسی، عکس جلد یا جابه‌جایی ترتیب */
export async function PATCH(request: Request, { params }: { params: { id: string; imageId: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before, error: beforeError } = await supabase
    .from("product_images")
    .select("id, url, alt_text, is_cover, sort_order")
    .eq("id", params.imageId)
    .eq("product_id", params.id)
    .maybeSingle();
  if (beforeError) return NextResponse.json({ ok: false, message: "خواندن تصویر انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "تصویر پیدا نشد." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const hasBody = body !== null && typeof body === "object" && !Array.isArray(body);
  const altProvided = hasBody && typeof body.alt === "string";
  const move: "up" | "down" | null = hasBody && (body.move === "up" || body.move === "down") ? body.move : null;
  const coverRequested = !hasBody || Object.keys(body).length === 0 || Boolean(body.isCover);
  if (!altProvided && !move && !coverRequested) {
    return NextResponse.json({ ok: false, message: "درخواست تغییر تصویر معتبر نیست." }, { status: 400 });
  }
  const meta = requestMeta(request);
  const messages: string[] = [];

  if (altProvided) {
    const alt = String(body.alt).trim();
    if (alt.length > 255) {
      return NextResponse.json({ ok: false, message: "متن جایگزین باید کمتر از ۲۵۵ نویسه باشد." }, { status: 400 });
    }
    const nextAlt = alt || null;
    const { error } = await supabase
      .from("product_images")
      .update({ alt_text: nextAlt })
      .eq("id", params.imageId)
      .eq("product_id", params.id);
    if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ متن جایگزین ناموفق بود." }, { status: 500 });
    await logAdminAction(guard.admin.id, "update_product_image_alt", "product_image", params.imageId, { alt_text: before.alt_text }, { alt_text: nextAlt }, meta);
    messages.push("متن جایگزین ذخیره شد");
  }

  if (coverRequested && !before.is_cover) {
    const { error: uncoverError } = await supabase.from("product_images").update({ is_cover: false }).eq("product_id", params.id);
    if (uncoverError) return NextResponse.json({ ok: false, message: "تنظیم تصویر جلد ناموفق بود." }, { status: 500 });
    const { error } = await supabase
      .from("product_images")
      .update({ is_cover: true })
      .eq("id", params.imageId)
      .eq("product_id", params.id);
    if (error) return NextResponse.json({ ok: false, message: "تنظیم تصویر جلد ناموفق بود." }, { status: 500 });
    await logAdminAction(guard.admin.id, "set_cover_image", "product_image", params.imageId, { is_cover: before.is_cover }, { is_cover: true, productId: params.id }, meta);
    messages.push("تصویر جلد شد");
  }

  if (move) {
    const { data: all, error: listError } = await supabase
      .from("product_images")
      .select("id, url, sort_order")
      .eq("product_id", params.id)
      .order("sort_order")
      .order("created_at");
    if (listError) return NextResponse.json({ ok: false, message: "خواندن ترتیب تصاویر انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    const list = (all ?? []) as { id: string; url: string; sort_order: number | null }[];
    const index = list.findIndex((row) => row.id === params.imageId);
    if (index < 0) return NextResponse.json({ ok: false, message: "تصویر پیدا نشد." }, { status: 404 });
    const target = index + (move === "up" ? -1 : 1);
    if (target < 0 || target >= list.length) {
      return NextResponse.json(
        { ok: false, message: move === "up" ? "این تصویر به ابتدای گالری رسیده است." : "این تصویر به انتهای گالری رسیده است." },
        { status: 409 }
      );
    }
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updates = reordered.map((row, position) => ({
      id: row.id,
      product_id: params.id,
      url: row.url,
      sort_order: (position + 1) * 10
    }));
    const { error: orderError } = await supabase.from("product_images").upsert(updates, { onConflict: "id" });
    if (orderError) return NextResponse.json({ ok: false, message: "ذخیرهٔ ترتیب تصاویر ناموفق بود." }, { status: 500 });
    await logAdminAction(
      guard.admin.id,
      "reorder_product_image",
      "product_image",
      params.imageId,
      list.map((row) => ({ id: row.id, sort_order: row.sort_order })),
      updates.map((row) => ({ id: row.id, sort_order: row.sort_order })),
      meta
    );
    messages.push("ترتیب تصاویر ذخیره شد");
  }

  if (!messages.length) return NextResponse.json({ ok: true, message: "تصویر همین حالا هم جلد محصول است." });
  return NextResponse.json({ ok: true, message: `${messages.join("؛ ")}.` });
}

/** حذف تصویر از گالری و پاک‌کردن فایل‌های WebP آن از دیسک */
export async function DELETE(request: Request, { params }: { params: { id: string; imageId: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before, error: beforeError } = await supabase
    .from("product_images")
    .select("id, product_id, url, alt_text, is_cover, sort_order")
    .eq("id", params.imageId)
    .eq("product_id", params.id)
    .maybeSingle();
  if (beforeError) return NextResponse.json({ ok: false, message: "خواندن تصویر انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "تصویر پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("product_images").delete().eq("id", params.imageId).eq("product_id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف تصویر ناموفق بود." }, { status: 500 });

  if (typeof before.url === "string" && before.url.startsWith("/media/")) {
    const { count } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("url", before.url);
    if ((count ?? 0) === 0) {
      const path = before.url.replace(/^\/media\//, "");
      await removeFile("media", path);
      if (/\.webp$/i.test(path)) await removeFile("media", path.replace(/\.webp$/i, "-480.webp"));
    }
  }

  await logAdminAction(guard.admin.id, "delete_product_image", "product_image", params.imageId, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "تصویر از گالری حذف شد." });
}
