import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { formatToman } from "@/lib/money";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "نان‌های تارت",
  description: "نان تنوری، لواش اتوماتیک، تست، باگت، پیتزا، روغنی و فطیر؛ همه با شناسهٔ بهداشتی و پخت روزانه در کاشمر."
};

export default async function ProductsPage() {
  const supabase = getSupabaseAdmin();
  const { data: categories } = supabase
    ? await supabase.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order")
    : { data: [] };
  const { data: products, error } = supabase
    ? await supabase.from("products").select("id, name, slug, short_description, price, health_id").eq("is_active", true)
    : { data: [], error: null };

  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <p className="text-xs font-bold text-tart-red-dark">فروشگاه</p>
      <h1 className="mt-1 text-3xl font-extrabold">نان‌های تارت</h1>
      {!isSupabaseConfigured() && (
        <p className="mt-6 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {missingConfigMessage()}
        </p>
      )}
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {(products ?? []).map((product: any) => (
          <Link key={product.id} href={`/products/${product.slug}`} className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:-translate-y-1.5">
            <h2 className="text-lg font-extrabold">{product.name}</h2>
            <p className="mt-2 line-clamp-2 text-sm text-tart-muted">{product.short_description}</p>
            <p className="mt-3 text-sm font-bold text-tart-red-dark">
              {product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
