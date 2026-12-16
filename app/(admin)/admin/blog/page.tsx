import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import BlogPostList from "@/components/admin/BlogPostList";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "مجله | پنل مدیریت نان تارت" };

type BlogPostSummary = { id: string; title: string; slug: string; category: string | null; status: "draft" | "published" | "archived"; published_at: string | null; updated_at: string };

export default async function AdminBlogPage() {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const { data, error } = supabase
    ? await supabase.from("blog_posts").select("id, title, slug, category, status, published_at, updated_at").order("updated_at", { ascending: false })
    : { data: [], error: null };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">مجله</h1><p className="mt-1 text-sm text-tart-muted">نوشته‌ها را پیش‌نویس کنید، منتشر کنید یا به‌روزرسانی کنید.</p></div>
        <Link href="/admin/blog/new" className="rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">نوشتهٔ تازه</Link>
      </div>
      {error && <p role="status" className="rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm text-tart-red-dark">فهرست نوشته‌ها بارگذاری نشد.</p>}
      <BlogPostList posts={(data ?? []) as BlogPostSummary[]} />
    </div>
  );
}
