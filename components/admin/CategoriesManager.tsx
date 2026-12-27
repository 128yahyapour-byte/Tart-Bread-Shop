"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { useLiveData } from "@/components/admin/AdminLive";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  product_count: number;
}

export default function CategoriesManager({ initial }: { initial: Category[] }) {
  const router = useRouter();
  const [items, setItems] = useLiveData(initial);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", description: "" });
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";

  function reorder(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) return;
    const next = [...items];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    setItems(next.map((item, index) => ({ ...item })));
    setDragIndex(null);
    void saveOrder(next);
  }

  async function saveOrder(list: Category[]) {
    setBusy(true);
    const response = await fetch("/api/admin/categories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: list.map((item) => item.id) })
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
  }

  async function create() {
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name, description: form.description })
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setForm({ name: "", description: "" });
      router.refresh();
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setBusy(true);
    const response = await fetch(`/api/admin/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setEditing(null);
      router.refresh();
    }
  }

  async function remove(id: string) {
    if (!(await confirmAction("این دسته حذف شود؟ محصولاتش بدون دسته می‌شوند."))) return;
    setBusy(true);
    const response = await fetch(`/api/admin/categories/${id}`, { method: "DELETE" });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-5">
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-3 text-xs text-tart-muted">
        برای تغییر ترتیب، هر ردیف را بگیرید و روی محل جدید رها کنید؛ ترتیب بلافاصله ذخیره می‌شود.
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title="هنوز دسته‌بندی ثبت نشده است."
          description="دسته‌های نان (تنوری، لواش، تست و…) را از فرم پایین بسازید تا محصولات در فروشگاه دسته‌بندی شوند."
          action={{
            label: "افزودن اولین دسته",
            onClick: () => {
              const input = document.getElementById("category-new-name");
              input?.scrollIntoView({ behavior: "smooth", block: "center" });
              input?.focus({ preventScroll: true });
            }
          }}
        />
      ) : (
      <ul className="space-y-2">
        {items.map((category, index) => (
          <li
            key={category.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => reorder(index)}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_2px_12px_rgba(26,26,26,.04)] ${dragIndex === index ? "opacity-50" : ""}`}
          >
            <div className="flex items-center gap-2">
              <span aria-hidden className="cursor-grab text-tart-muted">⠿</span>
              {editing === category.id ? (
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-1.5 text-sm"
                />
              ) : (
                <strong className="text-sm">{category.name}</strong>
              )}
              <span dir="ltr" className="font-latin text-[10px] text-tart-muted">{category.slug}</span>
              <span className="font-nums text-[10px] text-tart-muted">{category.product_count.toLocaleString("fa-IR")} محصول</span>
              {!category.is_active && <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">غیرفعال</span>}
            </div>
            <div className="flex items-center gap-2 text-xs">
              {editing === category.id ? (
                <>
                  <button type="button" onClick={() => void patch(category.id, { name: form.name })} className="rounded-full bg-tart-red px-3 py-1.5 font-bold text-white">ذخیره</button>
                  <button type="button" onClick={() => setEditing(null)} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 font-bold">انصراف</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => { setEditing(category.id); setForm({ name: category.name, description: category.description ?? "" }); }} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 font-bold transition hover:border-tart-red/40 hover:text-tart-red">
                    ویرایش نام
                  </button>
                  <button
                    type="button"
                    onClick={() => void patch(category.id, { isActive: !category.is_active })}
                    className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 font-bold transition hover:border-tart-red/40"
                  >
                    {category.is_active ? "غیرفعال کن" : "فعال کن"}
                  </button>
                  <button type="button" onClick={() => void remove(category.id)} className="rounded-full border border-tart-red/30 px-3 py-1.5 font-bold text-tart-red transition hover:bg-tart-red/8">
                    حذف
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-4"
      >
        <input id="category-new-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="نام دستهٔ جدید" className={`${inputClass} w-56`} required />
        <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="توضیح (اختیاری)" className={`${inputClass} flex-1`} />
        <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          افزودن دسته
        </button>
      </form>
    </div>
  );
}
