"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface Faq { id: string; question: string; answer: string; category: string | null; is_active: boolean; sort_order: number; }
const empty = { question: "", answer: "", category: "عمومی", isActive: true };

export default function FaqManager({ initial }: { initial: Faq[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const field = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(creating ? "/api/admin/faqs" : `/api/admin/faqs/${editing}`, {
        method: creating ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form)
      });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? "ذخیره انجام نشد.");
      if (result.ok) { setCreating(false); setEditing(null); setForm(empty); router.refresh(); }
    } catch { showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید."); }
    finally { setBusy(false); }
  }

  async function remove(item: Faq) {
    if (!(await confirmAction("این پرسش را حذف کنید؟"))) return;
    const result = await fetch(`/api/admin/faqs/${item.id}`, { method: "DELETE" }).then((response) => response.json());
    showAdminToast(result.ok ? "ok" : "err", result.message ?? "حذف انجام نشد.");
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-3">
      {initial.map((item) => <article key={item.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
        {editing === item.id ? (
          <form onSubmit={(event) => void save(event)} className="space-y-3">
            <input value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} required className={field} />
            <textarea value={form.answer} onChange={(event) => setForm({ ...form, answer: event.target.value })} rows={4} required className={field} />
            <div className="flex flex-wrap items-center gap-3"><input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className={`${field} w-52`} /><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />نمایش در سایت</label><button disabled={busy} className="rounded-full bg-tart-red px-4 py-2 text-xs font-bold text-white">ذخیره</button><button type="button" onClick={() => setEditing(null)} className="rounded-full border px-4 py-2 text-xs">انصراف</button></div>
          </form>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="max-w-3xl"><p className="text-sm font-extrabold">{item.question}</p><p className="mt-1 text-sm leading-7 text-tart-muted">{item.answer}</p><span className="mt-2 inline-block rounded-full bg-tart-cream px-3 py-1 text-[10px]">{item.category ?? "عمومی"}</span>{!item.is_active && <span className="mr-2 inline-block rounded-full bg-tart-red/8 px-3 py-1 text-[10px] text-tart-red-dark">پنهان</span>}</div><div className="flex gap-2"><button type="button" onClick={() => { setEditing(item.id); setForm({ question: item.question, answer: item.answer, category: item.category ?? "عمومی", isActive: item.is_active }); }} className="rounded-full border px-4 py-2 text-xs font-bold">ویرایش</button><button type="button" onClick={() => void remove(item)} className="rounded-full border border-tart-red/25 px-4 py-2 text-xs font-bold text-tart-red-dark">حذف</button></div></div>
        )}
      </article>)}
      {initial.length === 0 && !creating && !editing && (
        <AdminEmptyState
          title="هنوز پرسش متداولی ثبت نشده است."
          description="پرسش‌های پرتکرار مشتریان را با پاسخ روشن بنویسید تا در صفحهٔ راهنما نمایش داده شوند."
          action={{ label: "افزودن اولین پرسش", onClick: () => { setCreating(true); setForm(empty); } }}
        />
      )}
      {!creating && !editing && initial.length > 0 && <button type="button" onClick={() => { setCreating(true); setForm(empty); }} className="rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white">افزودن پرسش</button>}
      {creating && <form onSubmit={(event) => void save(event)} className="space-y-3 rounded-2xl border border-tart-charcoal/6 bg-white p-4"><h2 className="font-extrabold">پرسش تازه</h2><input placeholder="پرسش" value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} required className={field} /><textarea placeholder="پاسخ" value={form.answer} onChange={(event) => setForm({ ...form, answer: event.target.value })} rows={4} required className={field} /><div className="flex gap-2"><button disabled={busy} className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white">افزودن</button><button type="button" onClick={() => setCreating(false)} className="rounded-full border px-5 py-2.5 text-xs">انصراف</button></div></form>}
    </div>
  );
}
