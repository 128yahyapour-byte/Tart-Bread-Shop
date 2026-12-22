import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const CATALOG_SELECT =
  "id, name, slug, price, is_available_today, categories(name, slug), product_images(url, alt_text, is_cover, sort_order)";

/** فهرست عمومی محصولات فعال برای جست‌وجوی سربرگ؛ خواندن ساده و بدون هیچ دادهٔ خصوصی */
export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌داده متصل نیست.", products: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data, error } = await supabase
    .from("products")
    .select(CATALOG_SELECT)
    .eq("is_active", true)
    .order("is_featured", { ascending: false })
    .order("is_popular", { ascending: false })
    .order("name")
    .limit(100);
  if (error) {
    return NextResponse.json(
      { ok: false, message: "خواندن نان‌ها انجام نشد.", products: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const products = (data ?? []).map((product: any) => {
    const cover =
      product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0] ?? null;
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      category: product.categories?.name ?? null,
      categorySlug: product.categories?.slug ?? null,
      price: Number(product.price) || 0,
      availableToday: Boolean(product.is_available_today),
      image: cover?.url ?? null,
      imageAlt: cover?.alt_text ?? product.name
    };
  });

  return NextResponse.json({ ok: true, products }, { headers: { "Cache-Control": "no-store" } });
}
