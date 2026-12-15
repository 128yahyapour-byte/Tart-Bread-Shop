import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import ProductForm from "@/components/admin/ProductForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "محصول جدید | پنل مدیریت نان تارت" };

export default async function NewProductPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const { data: categories } = supabase
    ? await supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order")
    : { data: [] };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">افزودن محصول</h1>
      <ProductForm categories={(categories as any[]) ?? []} />
    </div>
  );
}
