"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface StaticPage {
  id: string;
  slug: string;
  title: string;
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;
  is_published: boolean;
}

const blankForm = { slug: "", title: "", content: "", metaTitle: "", metaDescription: "", isPublished: false };

export default function StaticPagesManager({ initial }: { initial: StaticPage[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [busy, setBusy] = useState(false);
  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";

  function edit(page: StaticPage) {
    setCreating(false);
    setEditing(page.id);
    setForm({ slug: page.slug, title: page.title, content: page.content ?? "", metaTitle: page.meta_title ?? "", metaDescription: page.meta_description ?? "", isPublished: page.is_published });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(creating ? "/api/admin/pages" : `/api/admin/pages/${editing}`, {
        method: creating ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? (result.ok ? "صفحه ذخیره شد." : "ذخیرهٔ صفحه انجام نشد."));
      if (response.ok && result.ok) {
        setCreating(false);
        setEditing(null);
        setForm(blankForm);
        router.refresh();
      }
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(page: StaticPage) {
    if (!(await confirmAction(`صفحهٔ «${page.title}» حذف شود؟`))) return;
    const response = await fetch(`/api/admin/pages/${page.id}`, { method: "DELETE" });
    const result = await response.json();
    showAdminToast(result.ok ? "ok" : "err", result.message ?? "حذف صفحه انجام نشد.");
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-4">
      {initial.map((page) => (
        <article key={page.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
          <div><strong>{page.title}</strong><p dir="ltr" className="font-latin text-xs text-tart-muted">/{page.slug}</p></div>
          <div className="flex items-center gap-2 text-xs">
            <span className={`rounded-full px-3 py-1 ${page.is_published ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/8 text-tart-muted"}`}>{page.is_published ? "منتشر" : "پیش‌نویس"}</span>
            <button type="button" onClick={() => edit(page)} className="rounded-full border border-tart-charcoal/10 px-4 py-2 font-bold">ویرایش</button>
            <button type="button" onClick={() => void remove(page)} className="rounded-full border border-tart-red/25 px-4 py-2 font-bold text-tart-red-dark">حذف</button>
          </div>
        </article>
      ))}
      {initial.length === 0 && !creating && !editing && (
        <AdminEmptyState
          title="هنوز صفحهٔ ثابتی ساخته نشده است."
          description="صفحه‌های معرفی، حقوقی و اطلاعاتی سایت را با محتوای Markdown بسازید."
          action={{ label: "ساخت اولین صفحه", onClick: () => { setForm(blankForm); setCreating(true); } }}
        />
      )}
      {!creating && !editing && initial.length > 0 && <button type="button" onClick={() => { setForm(blankForm); setCreating(true); }} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white">ساخت صفحه</button>}
      {(creating || editing) && (
        <form onSubmit={(event) => void save(event)} className="space-y-3 rounded-3xl border border-tart-charcoal/6 bg-white p-5">
          <h2 className="text-lg font-extrabold">{creating ? "صفحهٔ تازه" : "ویرایش صفحه"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold">نشانی انگلیسی<input dir="ltr" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase().replace(/\s+/g, "-") })} pattern="[a-z0-9]+(-[a-z0-9]+)*" required className={`${inputClass} mt-1.5 text-left font-normal`} /></label>
            <label className="block text-xs font-bold">عنوان<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required className={`${inputClass} mt-1.5 font-normal`} /></label>
          </div>
          <label className="block text-xs font-bold">محتوا<textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} rows={12} minLength={20} required className={`${inputClass} mt-1.5 font-normal leading-7`} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold">عنوان سئو<input value={form.metaTitle} onChange={(event) => setForm({ ...form, metaTitle: event.target.value })} className={`${inputClass} mt-1.5 font-normal`} /></label>
            <label className="block text-xs font-bold">توضیح سئو<input value={form.metaDescription} onChange={(event) => setForm({ ...form, metaDescription: event.target.value })} className={`${inputClass} mt-1.5 font-normal`} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm({ ...form, isPublished: event.target.checked })} /> انتشار عمومی</label>
          <div className="flex gap-2"><button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60">{busy ? "در حال ذخیره…" : "ذخیره"}</button><button type="button" onClick={() => { setCreating(false); setEditing(null); }} className="rounded-full border border-tart-charcoal/10 px-5 py-2.5 text-sm font-bold">انصراف</button></div>
        </form>
      )}
    </div>
  );
}
