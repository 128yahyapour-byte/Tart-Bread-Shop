import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const slugsReserved = new Set(["new", "edit"]);

function slugify(value: string): string {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s/]+/g, "-")
    .replace(/[^a-z0-9\u0600-\u06FF-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function uniqueSlug(supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>, base: string): Promise<string> {
  let slug = base || "product";
  for (let i = 0; i < 40; i += 1) {
    if (!slugsReserved.has(slug)) {
      const { data } = await supabase.from("products").select("id").eq("slug", slug).maybeSingle();
      if (!data) return slug;
    }
    slug = `${base}-${i + 2}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** ایجاد محصول (نقش کارمند و بالاتر) */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  if (name.length < 2) {
    return NextResponse.json({ ok: false, message: "نام محصول را وارد کنید." }, { status: 400 });
  }
  const slugBase = slugify(String(body?.slug ?? "") || slugify(name) || `nan-${Date.now().toString(36).slice(-6)}`);
  const slug = await uniqueSlug(supabase, slugBase);

  const { data, error } = await supabase
    .from("products")
    .insert({
      name,
      slug,
      category_id: body?.categoryId || null,
      short_description: String(body?.shortDescription ?? "").slice(0, 300) || null,
      description: body?.description ?? null,
      ingredients: body?.ingredients ?? null,
      unit: ["بسته", "عدد", "کیلو"].includes(String(body?.unit ?? "")) ? String(body.unit) : null,
      pieces_count: Number.isInteger(Number(body?.piecesCount ?? body?.pieces_count)) ? Math.max(0, Number(body?.piecesCount ?? body?.pieces_count) || 0) : null,
      price: Math.max(0, Number(body?.price) || 0),
      compare_price: body?.comparePrice ? Math.max(0, Number(body.comparePrice)) : null,
      cost_price: body?.costPrice ? Math.max(0, Number(body.costPrice)) : null,
      health_id: body?.healthId ?? null,
      weight_grams: body?.weightGrams ? Number(body.weightGrams) : null,
      daily_stock: Number.isInteger(Number(body?.daily_stock ?? body?.dailyStock)) ? Math.max(0, Number(body?.daily_stock ?? body?.dailyStock) || 0) : 0,
      min_order_qty: Math.max(1, Number(body?.minOrderQty) || 1),
      max_order_qty: Math.max(1, Number(body?.maxOrderQty) || 20),
      is_active: body?.isActive !== false,
      is_featured: Boolean(body?.isFeatured),
      is_new: Boolean(body?.isNew),
      is_popular: Boolean(body?.isPopular),
      is_available_today: body?.isAvailableToday !== false,
      meta_title: body?.metaTitle ?? null,
      meta_description: body?.metaDescription ?? null,
      published_at: new Date().toISOString(),
      created_by: guard.admin.id
    })
    .select("id, slug")
    .single();

  if (error || !data) {
    return NextResponse.json({ ok: false, message: "ایجاد محصول ناموفق بود: " + error?.message }, { status: 500 });
  }
  await logAdminAction(guard.admin.id, "create_product", "product", data.id, null, { name, slug }, requestMeta(request));
  return NextResponse.json({ ok: true, id: data.id, slug: data.slug, message: "محصول ساخته شد." });
}
