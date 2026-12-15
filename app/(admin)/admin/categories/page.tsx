import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import CategoriesManager from "@/components/admin/CategoriesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "دسته‌ها | پنل مدیریت نان تارت" };

export default async function CategoriesPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();

  const categories = supabase
    ? (
        await supabase
          .from("categories")
          .select("id, name, slug, description, is_active, sort_order, products(count)")
          .order("sort_order")
      ).data ?? []
    : [];

  const mapped = categories.map((category: any) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    is_active: category.is_active,
    product_count: category.products?.[0]?.count ?? 0
  }));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">دسته‌ها</h1>
      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}
      <CategoriesManager initial={mapped} />
    </div>
  );
}
