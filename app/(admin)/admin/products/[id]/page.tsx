import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import ProductForm from "@/components/admin/ProductForm";
import ProductCopyButton from "@/components/admin/ProductCopyButton";
import ImageManager from "@/components/admin/ImageManager";
import VariantsManager from "@/components/admin/VariantsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "ویرایش محصول | پنل مدیریت نان تارت" };

export default async function EditProductPage({ params }: { params: { id: string } }) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const [productResult, imagesResult, variantsResult, categoriesResult] = await Promise.all([
    supabase.from("products").select("*").eq("id", params.id).maybeSingle(),
    supabase.from("product_images").select("*").eq("product_id", params.id).order("created_at"),
    supabase.from("product_variants").select("*").eq("product_id", params.id).order("sort_order"),
    supabase.from("categories").select("id, name").order("sort_order")
  ]);

  const product = productResult.data;
  if (!product) notFound();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">ویرایش: {product.name}</h1>
          <p dir="ltr" className="mt-1 font-latin text-xs text-tart-muted">{product.slug}</p>
        </div>
        <ProductCopyButton productId={product.id} productName={product.name} />
      </div>
      <ProductForm product={product} categories={(categoriesResult.data as any[]) ?? []} />
      <ImageManager productId={product.id} images={(imagesResult.data as any[]) ?? []} />
      <VariantsManager productId={product.id} variants={(variantsResult.data as any[]) ?? []} />
    </div>
  );
}
