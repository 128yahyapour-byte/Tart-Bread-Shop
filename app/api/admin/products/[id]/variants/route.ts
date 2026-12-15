import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** افزودن واریانت (مثلاً «بستهٔ ۵ عددی») */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const price = Number(body?.price);
  if (!name || !Number.isFinite(price) || price < 0) {
    return NextResponse.json({ ok: false, message: "نام واریانت و قیمت معتبر لازم است." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("product_variants")
    .insert({
      product_id: params.id,
      name,
      sku: body?.sku ? String(body.sku) : null,
      price,
      compare_price: body?.comparePrice ? Number(body.comparePrice) : null,
      weight_grams: body?.weightGrams ? Number(body.weightGrams) : null,
      stock: Math.max(0, Number(body?.stock) || 0)
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, message: "افزودن واریانت ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "add_product_variant", "product_variant", data.id, null, { name, price }, requestMeta(request));
  return NextResponse.json({ ok: true, variant: data, message: "واریانت اضافه شد." });
}

/** ویرایش واریانت */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const variantId = String(body?.variantId ?? "");
  const { data: before } = await supabase
    .from("product_variants")
    .select("*")
    .eq("id", variantId)
    .eq("product_id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "واریانت پیدا نشد." }, { status: 404 });

  const update: Record<string, unknown> = {};
  if (body?.name !== undefined) update.name = String(body.name).trim();
  if (body?.price !== undefined) update.price = Number(body.price);
  if (body?.stock !== undefined) update.stock = Math.max(0, Number(body.stock));
  if (body?.isActive !== undefined) update.is_active = Boolean(body.isActive);

  const { error } = await supabase.from("product_variants").update(update).eq("id", variantId);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ واریانت ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "update_product_variant", "product_variant", variantId, before, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "واریانت ذخیره شد." });
}

/** حذف واریانت */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const variantId = String(body?.variantId ?? "");
  const { data: before } = await supabase
    .from("product_variants")
    .select("*")
    .eq("id", variantId)
    .eq("product_id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "واریانت پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("product_variants").delete().eq("id", variantId);
  if (error) return NextResponse.json({ ok: false, message: "حذف واریانت ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "delete_product_variant", "product_variant", variantId, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "واریانت حذف شد." });
}
