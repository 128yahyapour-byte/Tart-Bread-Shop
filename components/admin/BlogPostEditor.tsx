"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  category: string | null;
  tags: string[] | null;
  cover_image: string | null;
  cover_image_alt: string | null;
  status: "draft" | "published" | "archived";
  meta_title: string | null;
  meta_description: string | null;
}

export default function BlogPostEditor({ post }: { post?: BlogPost }) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    content: post?.content ?? "",
    category: post?.category ?? "راهنمای نان",
    tags: post?.tags?.join(", ") ?? "",
    coverImage: post?.cover_image ?? "",
    coverImageAlt: post?.cover_image_alt ?? "",
    status: post?.status ?? "draft" as "draft" | "published" | "archived",
    metaTitle: post?.meta_title ?? "",
    metaDescription: post?.meta_description ?? ""
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(post ? `/api/admin/blog/${post.id}` : "/api/admin/blog", {
        method: post ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean)
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setMessage(result.message ?? "ذخیرهٔ نوشته انجام نشد.");
        return;
      }
      setMessage(result.message ?? "نوشته ذخیره شد.");
      if (!post) router.push(`/admin/blog/${result.id}`);
      router.refresh();
    } catch {
      setMessage("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-3xl border border-tart-charcoal/6 bg-white p-5">
      {message && <p role="status" className="rounded-xl bg-tart-gold/10 p-3 text-sm text-tart-brown">{message}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs font-bold">عنوان نوشته<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={500} required className={`${inputClass} mt-1.5 font-normal`} /></label>
        <label className="block text-xs font-bold">نشانی انگلیسی (slug)<input dir="ltr" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase().replace(/\s+/g, "-") })} pattern="[a-z0-9]+(-[a-z0-9]+)*" required className={`${inputClass} mt-1.5 text-left font-latin font-normal`} /></label>
        <label className="block text-xs font-bold">دسته<input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className={`${inputClass} mt-1.5 font-normal`} /></label>
        <label className="block text-xs font-bold">برچسب‌ها (با ویرگول جدا کنید)<input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} className={`${inputClass} mt-1.5 font-normal`} /></label>
      </div>
      <label className="block text-xs font-bold">خلاصهٔ نوشته<textarea value={form.excerpt} onChange={(event) => setForm({ ...form, excerpt: event.target.value })} maxLength={500} rows={2} className={`${inputClass} mt-1.5 font-normal`} /></label>
      <label className="block text-xs font-bold">متن نوشته<textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} minLength={20} rows={16} required className={`${inputClass} mt-1.5 font-normal leading-7`} /></label>
      <p className="-mt-2 text-[11px] leading-6 text-tart-muted">قالب سادهٔ Markdown پشتیبانی می‌شود: ## تیتر، **متن پررنگ** و فهرست با خط تیره. HTML اجرا نمی‌شود.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs font-bold">نشانی تصویر جلد<input dir="ltr" value={form.coverImage} onChange={(event) => setForm({ ...form, coverImage: event.target.value })} className={`${inputClass} mt-1.5 text-left font-normal`} /></label>
        <label className="block text-xs font-bold">متن جایگزین تصویر<input value={form.coverImageAlt} onChange={(event) => setForm({ ...form, coverImageAlt: event.target.value })} className={`${inputClass} mt-1.5 font-normal`} /></label>
        <label className="block text-xs font-bold">عنوان سئو<input value={form.metaTitle} onChange={(event) => setForm({ ...form, metaTitle: event.target.value })} maxLength={255} className={`${inputClass} mt-1.5 font-normal`} /></label>
        <label className="block text-xs font-bold">توضیح سئو<input value={form.metaDescription} onChange={(event) => setForm({ ...form, metaDescription: event.target.value })} maxLength={500} className={`${inputClass} mt-1.5 font-normal`} /></label>
        <label className="block text-xs font-bold">وضعیت انتشار<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as typeof form.status })} className={`${inputClass} mt-1.5 font-normal`}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option><option value="archived">بایگانی</option></select></label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? "در حال ذخیره…" : "ذخیرهٔ نوشته"}</button>
        {post?.status === "published" && <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold">نمایش نوشته</a>}
      </div>
    </form>
  );
}
