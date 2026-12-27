import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { faNumber } from "@/lib/money";
import { dailyStockUsedToday } from "@/lib/admin/tehran";
import ProductsBulkTable from "@/components/admin/ProductsBulkTable";
import AdminLiveFilters from "@/components/admin/AdminLiveFilters";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";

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
  const hasActiveFilters = Boolean(q || categoryId || status !== "all");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="محصولات"
        description={`${faNumber(count)} محصول · صفحهٔ ${faNumber(page)} از ${faNumber(pages)}`}
        actions={
          <>
            <Link href="/admin/products?status=inactive" className={`rounded-full border px-5 py-3 text-sm font-bold transition ${status === "inactive" ? "border-tart-red bg-tart-red text-white hover:bg-tart-red-dark" : "border-tart-red/25 bg-white text-tart-red-dark hover:bg-tart-red/8"}`}>
              غیرفعال‌ها
            </Link>
            <Link href={`/admin/products/${"new"}`} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
              افزودن محصول
            </Link>
          </>
        }
      />

      <AdminFilterBar
        label="فیلتر محصولات"
        clear={
          hasActiveFilters ? (
            <Link
              href="/admin/products"
              className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              پاک‌کردن فیلترها
            </Link>
          ) : null
        }
      >
        <AdminLiveFilters className="flex flex-wrap items-center gap-2">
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
        </AdminLiveFilters>
      </AdminFilterBar>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      {status === "inactive" && (
        <section aria-label="غیرفعال‌ها" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tart-red/15 bg-tart-red/5 px-4 py-3">
          <div>
            <h2 className="text-base font-extrabold text-tart-red-dark">غیرفعال‌ها</h2>
            <p className="mt-0.5 text-xs text-tart-muted">سفارش‌ها و عکس‌های این محصول‌ها حفظ شده است؛ با «بازگردانی» دوباره فعال می‌شوند.</p>
          </div>
          <Link href="/admin/products" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:text-tart-red">همهٔ محصولات</Link>
        </section>
      )}

      <ProductsBulkTable
        rows={products.map((product) => ({ product, usedToday: dailyStockUsedToday(product) }))}
        filtered={hasActiveFilters}
        clearHref="/admin/products"
      />

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs font-bold">
          {page > 1 && <Link href={buildUrl({ page: String(page - 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">قبلی</Link>}
          <span className="text-tart-muted">صفحهٔ {faNumber(page)} از {faNumber(pages)}</span>
          {page < pages && <Link href={buildUrl({ page: String(page + 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">بعدی</Link>}
        </div>
      )}

      <AdminResultsCount>
        {faNumber(count)} محصول · صفحهٔ {faNumber(page)} از {faNumber(pages)}
      </AdminResultsCount>
    </div>
  );
}
