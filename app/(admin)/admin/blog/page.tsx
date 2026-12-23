import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import BlogPostList from "@/components/admin/BlogPostList";
import AdminPagination from "@/components/admin/AdminPagination";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "مجله | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

const PAGE_SIZE = 20;

type BlogPostSummary = { id: string; title: string; slug: string; category: string | null; status: "draft" | "published" | "archived"; published_at: string | null; updated_at: string };

export default async function AdminBlogPage({
  searchParams
}: {
  searchParams?: { page?: string };
}) {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const page = Math.max(1, Number(searchParams?.page) || 1);

  let count = 0;
  let posts: BlogPostSummary[] = [];
  let error = null as { message: string } | null;
  if (supabase) {
    const from = (page - 1) * PAGE_SIZE;
    const result = await supabase
      .from("blog_posts")
      .select("id, title, slug, category, status, published_at, updated_at", { count: "exact" })
      .order("updated_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    posts = (result.data ?? []) as BlogPostSummary[];
    count = result.count ?? 0;
    error = result.error;
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/blog?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">مجله</h1><p className="mt-1 text-sm text-tart-muted">نوشته‌ها را پیش‌نویس کنید، منتشر کنید یا به‌روزرسانی کنید.</p></div>
        <Link href="/admin/blog/new" className="rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">نوشتهٔ تازه</Link>
      </div>
      {error && <p role="status" className="rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm text-tart-red-dark">فهرست نوشته‌ها بارگذاری نشد.</p>}
      <div id="blog-list-top">
        <BlogPostList posts={posts} />
      </div>
      {pages > 1 && (
        <AdminPagination page={page} pages={pages} total={count} unit="نوشته" anchorId="blog-list-top" buildUrl={buildUrl} label="صفحه" />
      )}
    </div>
  );
}
