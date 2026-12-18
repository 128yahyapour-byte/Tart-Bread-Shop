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

async function uniqueSlug(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  base: string
): Promise<string> {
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

/** کپی یک محصول همراه با عکس‌ها و واریانت‌هایش */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: productRow, error: productError } = await supabase
    .from("products")
    .select("*")
    .eq("id", params.id)
    .maybeSingle();
  if (productError) {
    return NextResponse.json({ ok: false, message: "خواندن محصول برای کپی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!productRow) {
    return NextResponse.json({ ok: false, message: "محصولی که باید کپی شود پیدا نشد یا حذف شده است." }, { status: 404 });
  }

  const [imagesRes, variantsRes] = await Promise.all([
    supabase
      .from("product_images")
      .select("url, alt_text, width, height, sort_order, is_cover")
      .eq("product_id", params.id)
      .order("sort_order"),
    supabase
      .from("product_variants")
      .select("name, sku, price, compare_price, weight_grams, stock, is_active, sort_order")
      .eq("product_id", params.id)
      .order("sort_order")
  ]);
  if (imagesRes.error || variantsRes.error) {
    return NextResponse.json(
      { ok: false, message: "خواندن عکس‌ها یا واریانت‌های محصول برای کپی انجام نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
  const images = (imagesRes.data ?? []) as {
    url: string;
    alt_text: string | null;
    width: number | null;
    height: number | null;
    sort_order: number | null;
    is_cover: boolean | null;
  }[];
  const variants = (variantsRes.data ?? []) as {
    name: string;
    sku: string | null;
    price: number;
    compare_price: number | null;
    weight_grams: number | null;
    stock: number | null;
    is_active: boolean | null;
    sort_order: number | null;
  }[];

  const source = productRow as Record<string, unknown>;
  const originalName = String(source.name ?? "").trim() || "محصول";
  const suffix = " (کپی)";
  const copiedName =
    (originalName + suffix).length <= 255
      ? `${originalName}${suffix}`
      : `${originalName.slice(0, 255 - suffix.length)}${suffix}`;
  const baseSlug = slugify(`${String(source.slug ?? "") || originalName}-copy`).slice(0, 200) || "product-copy";
  const slug = await uniqueSlug(supabase, baseSlug);

  const {
    id: _id,
    name: _name,
    slug: _slug,
    created_at: _createdAt,
    updated_at: _updatedAt,
    created_by: _createdBy,
    ...rest
  } = source;

  const { data: copied, error: insertError } = await supabase
    .from("products")
    .insert({ ...rest, name: copiedName, slug, created_by: guard.admin.id })
    .select("id, name, slug")
    .single();
  if (insertError || !copied) {
    return NextResponse.json({ ok: false, message: "ساخت کپی محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  try {
    if (images.length > 0) {
      const { error: imagesError } = await supabase.from("product_images").insert(
        images.map((image) => ({
          product_id: copied.id,
          url: image.url,
          alt_text: image.alt_text ?? null,
          width: image.width ?? null,
          height: image.height ?? null,
          sort_order: image.sort_order ?? 0,
          is_cover: Boolean(image.is_cover)
        }))
      );
      if (imagesError) throw imagesError;
    }
    if (variants.length > 0) {
      const { error: variantsError } = await supabase.from("product_variants").insert(
        variants.map((variant) => ({
          product_id: copied.id,
          name: variant.name,
          sku: variant.sku ?? null,
          price: Number(variant.price) || 0,
          compare_price: variant.compare_price ?? null,
          weight_grams: variant.weight_grams ?? null,
          stock: Math.max(0, Number(variant.stock) || 0),
          is_active: variant.is_active !== false,
          sort_order: variant.sort_order ?? 0
        }))
      );
      if (variantsError) throw variantsError;
    }
  } catch {
    // کپی ناقص نباید در فهرست بماند؛ حذف محصول، عکس‌ها و واریانت‌های کپی‌شده را هم پاک می‌کند.
    await supabase.from("products").delete().eq("id", copied.id);
    return NextResponse.json(
      { ok: false, message: "کپی عکس‌ها یا واریانت‌ها انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    "copy_product",
    "product",
    copied.id,
    { source_product_id: productRow.id, name: productRow.name, slug: productRow.slug },
    { name: copied.name, slug: copied.slug, copied_images: images.length, copied_variants: variants.length },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, id: copied.id, slug: copied.slug, message: "کپی محصول با عکس‌ها و واریانت‌ها ساخته شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
