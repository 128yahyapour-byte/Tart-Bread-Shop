import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { formatToman, faNumber } from "@/lib/money";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";
export const metadata = { title: "محصولات | پنل مدیریت نان تارت" };

const PAGE_SIZE = 12;

export default async function AdminProductsPage({
  searchParams
}: {
  searchParams: { q?: string; category?: string; status?: string; page?: string };
}) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const categoryId = searchParams.category ?? "";
  const status = searchParams.status ?? "all";
  const page = Math.max(1, Number(searchParams.page) || 1);

  const { data: categories } = supabase
    ? await supabase.from("categories").select("id, name, sort_order").order("sort_order")
    : { data: [] };

  let count = 0;
  let products: any[] = [];
  if (supabase) {
    let query = supabase
      .from("products")
      .select("id, name, slug, price, is_active, is_available_today, is_featured, daily_stock, daily_stock_used, daily_stock_date, category_id, categories(name), product_images(url, is_cover)", { count: "exact" });
    if (q) query = query.ilike("name", `%${q}%`);
    if (categoryId) query = query.eq("category_id", categoryId);
    if (status === "active") query = query.eq("is_active", true);
    if (status === "inactive") query = query.eq("is_active", false);
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query
      .order("name")
      .range(from, from + PAGE_SIZE - 1);
    if (!error) {
      products = data ?? [];
      count = exact ?? 0;
    }
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ q, category: categoryId, status, page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/products?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">محصولات</h1>
          <p className="mt-1 text-sm text-tart-muted">{faNumber(count)} محصول · صفحهٔ {faNumber(page)} از {faNumber(pages)}</p>
        </div>
        <Link href="/admin/products/new" className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
          افزودن محصول
        </Link>
      </div>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <form className="flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="جست‌وجوی نام محصول…"
          className="min-w-52 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
        />
        <select name="category" defaultValue={categoryId} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
          <option value="">همهٔ دسته‌ها</option>
          {(categories ?? []).map((category: any) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        <select name="status" defaultValue={status} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
          <option value="all">همه</option>
          <option value="active">فعال</option>
          <option value="inactive">غیرفعال</option>
        </select>
        <button type="submit" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">نام</th>
              <th className="p-3 text-right font-bold">دسته</th>
              <th className="p-3 text-right font-bold">قیمت</th>
              <th className="p-3 text-right font-bold">موجودی روز</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const remaining = dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product));
              const cover = product.product_images?.find((image: any) => image.is_cover) ?? product.product_images?.[0];
              return (
                <tr key={product.id} className="border-b border-tart-charcoal/4 hover:bg-tart-cream/60">
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-xl border border-tart-charcoal/8 bg-white">
                        {cover?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cover.url} alt={product.name} className="h-full w-full object-contain p-1" loading="lazy" />
                        ) : (
                          <span className="font-latin text-[8px] font-bold text-tart-brown/50">TART</span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <Link href={`/admin/products/${product.id}`} className="font-bold hover:text-tart-red">{product.name}</Link>
                        <span dir="ltr" className="block font-latin text-[10px] text-tart-muted">{product.slug}</span>
                        {product.is_featured && <span className="mt-1 inline-block rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">ویژه</span>}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-xs">{product.categories?.name ?? "—"}</td>
                  <td className="p-3 font-nums text-xs">{product.price > 0 ? formatToman(product.price, false) : "قیمت روز"}</td>
                  <td className="p-3 font-nums text-xs">
                    {product.daily_stock === 0 ? "نامحدود" : remaining > 0 ? faNumber(remaining) : "ناموجود"}
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${product.is_active ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"}`}>
                      {product.is_active ? "فعال" : "غیرفعال"}
                    </span>
                  </td>
                  <td className="p-3 text-left">
                    <Link href={`/admin/products/${product.id}`} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red">
                      ویرایش
                    </Link>
                  </td>
                </tr>
              );
            })}
            {products.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-tart-muted">محصولی با این فیلترها پیدا نشد.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs font-bold">
          {page > 1 && <Link href={buildUrl({ page: String(page - 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">قبلی</Link>}
          <span className="text-tart-muted">صفحهٔ {faNumber(page)} از {faNumber(pages)}</span>
          {page < pages && <Link href={buildUrl({ page: String(page + 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">بعدی</Link>}
        </div>
      )}
    </div>
  );
}
