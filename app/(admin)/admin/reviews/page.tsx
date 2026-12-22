import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import ReviewsManager from "@/components/admin/ReviewsManager";
import AdminPagination from "@/components/admin/AdminPagination";

export const dynamic = "force-dynamic";
export const metadata = { title: "نظرهای محصولات | پنل مدیریت نان تارت" };

const PAGE_SIZE = 20;

export default async function AdminReviewsPage({
  searchParams
}: {
  searchParams?: { page?: string };
}) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const page = Math.max(1, Number(searchParams?.page) || 1);

  let count = 0;
  let rows: any[] = [];
  if (supabase) {
    const from = (page - 1) * PAGE_SIZE;
    const result = await supabase
      .from("product_reviews")
      .select("id, product_id, order_id, rating, title, content, status, is_verified_purchase, admin_reply, created_at, products(name), customers(full_name), orders(order_number)", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    rows = result.data ?? [];
    count = result.count ?? 0;
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/reviews?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">نظرهای محصولات</h1>
      <div id="reviews-list-top">
        <ReviewsManager initial={rows} />
      </div>
      {pages > 1 && (
        <AdminPagination page={page} pages={pages} total={count} unit="نظر" anchorId="reviews-list-top" buildUrl={buildUrl} label="صفحه" />
      )}
    </div>
  );
}
