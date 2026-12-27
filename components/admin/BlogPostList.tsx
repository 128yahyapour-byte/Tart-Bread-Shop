"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatJalali } from "@/lib/jalali";

type BlogPostSummary = { id: string; title: string; slug: string; category: string | null; status: "draft" | "published" | "archived"; published_at: string | null; updated_at: string };
const statusLabels: Record<BlogPostSummary["status"], string> = { draft: "پیش‌نویس", published: "منتشرشده", archived: "بایگانی" };

export default function BlogPostList({ posts }: { posts: BlogPostSummary[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function remove(post: BlogPostSummary) {
    if (!(await confirmAction(`نوشتهٔ «${post.title}» حذف شود؟`))) return;
    setBusyId(post.id);
    try {
      const response = await fetch(`/api/admin/blog/${post.id}`, { method: "DELETE" });
      const result = await response.json();
      showAdminToast(response.ok && result.ok ? "ok" : "err", result.message ?? "حذف نوشته انجام نشد.");
      if (response.ok && result.ok) router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {posts.map((post) => (
        <article key={post.id} className="grid gap-4 rounded-2xl border border-tart-charcoal/6 bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-extrabold">{post.title}</h2>
              <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${post.status === "published" ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"}`}>{statusLabels[post.status]}</span>
            </div>
            <p dir="ltr" className="mt-1 text-right font-latin text-xs text-tart-muted">/blog/{post.slug}</p>
            <p className="mt-1 text-xs text-tart-muted">{post.category || "مجله"} · آخرین تغییر {formatJalali(post.updated_at, true)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/blog/${post.id}`} className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold">ویرایش</Link>
            {post.status === "published" && <Link href={`/blog/${post.slug}`} target="_blank" className="rounded-full border border-tart-green/20 px-4 py-2 text-xs font-bold text-tart-green">نمایش</Link>}
            <button type="button" disabled={busyId === post.id} onClick={() => void remove(post)} className="rounded-full border border-tart-red/20 px-4 py-2 text-xs font-bold text-tart-red-dark disabled:opacity-50">{busyId === post.id ? "در حال حذف…" : "حذف"}</button>
          </div>
        </article>
      ))}
      {!posts.length && (
        <AdminEmptyState
          title="هنوز نوشته‌ای در مجله ندارید."
          description="اولین مقالهٔ مجله را بنویسید یا پیش‌نویس کنید تا در وبلاگ فروشگاه دیده شود."
          action={{ label: "نوشتن اولین مقاله", href: "/admin/blog/new" }}
        />
      )}
    </div>
  );
}
