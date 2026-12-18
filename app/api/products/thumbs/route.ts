import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const idsSchema = z.string().min(1);

/** عکس و نام تازهٔ اقلام سبد برای سبدهای ذخیره‌شده در مرورگر (بدون نیاز به ورود). */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("ids") ?? "";
  const parsed = idsSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ ok: true, items: [] });

  const ids = [...new Set(raw.split(",").map((value) => value.trim()).filter(Boolean))].slice(0, 50);
  if (!ids.length) return NextResponse.json({ ok: true, items: [] });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: true, items: [] });

  const [{ data: products }, { data: images }] = await Promise.all([
    supabase.from("products").select("id, name, slug, price, is_active, product_images(url, is_cover, sort_order)").in("id", ids),
    supabase.from("product_images").select("product_id, url, is_cover, sort_order").in("product_id", ids).order("sort_order")
  ]);
  const byImage = new Map<string, string>();
  for (const image of images ?? []) {
    if (!byImage.has(image.product_id) || image.is_cover) byImage.set(image.product_id, image.url);
  }
  const nestedImages = new Map<string, string>();
  for (const product of products ?? []) {
    const cover = (product.product_images ?? []).find((image: any) => image.is_cover) ?? product.product_images?.[0];
    if (cover?.url) nestedImages.set(product.id, cover.url);
  }

  return NextResponse.json({
    ok: true,
    items: (products ?? []).flatMap((product) => {
      const image = byImage.get(product.id) ?? nestedImages.get(product.id) ?? null;
      return product.is_active
        ? [{ productId: product.id, name: product.name, slug: product.slug, price: product.price, image }]
        : [];
    })
  }, { headers: { "Cache-Control": "private, no-store" } });
}
