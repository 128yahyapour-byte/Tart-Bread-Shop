import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import TestimonialsManager from "@/components/admin/TestimonialsManager";
import AdminPagination from "@/components/admin/AdminPagination";

export const dynamic = "force-dynamic";
export const metadata = { title: "بازخورد مشتریان | پنل مدیریت نان تارت" };

const PAGE_SIZE = 20;

export default async function AdminTestimonialsPage({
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
      .from("testimonials")
      .select("id, customer_name, rating, content, status, is_featured, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    rows = result.data ?? [];
    count = result.count ?? 0;
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/testimonials?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">بازخورد مشتریان</h1>
      <div id="testimonials-list-top">
        <TestimonialsManager initial={rows} />
      </div>
      {pages > 1 && (
        <AdminPagination page={page} pages={pages} total={count} unit="بازخورد" anchorId="testimonials-list-top" buildUrl={buildUrl} label="صفحه" />
      )}
    </div>
  );
}
