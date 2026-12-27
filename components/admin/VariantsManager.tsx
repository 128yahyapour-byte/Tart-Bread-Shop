"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Variant {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  stock: number;
  is_active: boolean;
}

export default function VariantsManager({ productId, variants }: { productId: string; variants: Variant[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [form, setForm] = useState({ name: "", sku: "", price: "", stock: "0" });

  async function add() {
    setBusy(true);
    setStatus(null);
    const response = await fetch(`/api/admin/products/${productId}/variants`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name, sku: form.sku, price: Number(form.price), stock: Number(form.stock) })
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setForm({ name: "", sku: "", price: "", stock: "0" });
      router.refresh();
    }
  }

  async function remove(variantId: string) {
    if (!(await confirmAction("این واریانت حذف شود؟"))) return;
    const response = await fetch(`/api/admin/products/${productId}/variants`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId })
    });
    const result = await response.json();
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  const inputClass = "rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs";

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="mb-4 text-base font-extrabold">واریانت‌ها (اندازه/بسته‌بندی)</h2>
      {variants.length === 0 && (
        <div className="mb-4">
          <AdminEmptyState
            title="هنوز گونه‌ای برای این محصول ثبت نشده است."
            description="اگر این محصول اندازه یا بسته‌بندی متفاوت دارد، از فرم زیر گونه‌ای با قیمت و موجودی اضافه کنید."
            action={{
              label: "افزودن گونه",
              onClick: () => document.getElementById("variant-name-input")?.focus()
            }}
          />
        </div>
      )}
      {variants.length > 0 && (
        <ul className="mb-4 divide-y divide-tart-charcoal/6 text-sm">
          {variants.map((variant) => (
            <li key={variant.id} className="flex items-center justify-between gap-2 py-2">
              <strong className="text-xs">{variant.name}</strong>
              <span dir="ltr" className="font-nums text-xs text-tart-muted">{variant.sku ?? "—"}</span>
              <span className="font-nums text-xs">{variant.price.toLocaleString("fa-IR")} تومان</span>
              <span className="font-nums text-xs">موجودی: {variant.stock.toLocaleString("fa-IR")}</span>
              <button type="button" onClick={() => void remove(variant.id)} className="text-xs font-bold text-tart-red">
                حذف
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <input id="variant-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="نام واریانت (مثل بستهٔ ۵ عددی)" className={`${inputClass} w-56`} />
        <input dir="ltr" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="SKU" className={`${inputClass} w-28 text-left`} />
        <input dir="ltr" type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="قیمت تومان" className={`${inputClass} w-32 text-left font-nums`} />
        <input dir="ltr" type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="موجودی" className={`${inputClass} w-24 text-left font-nums`} />
        <button type="button" onClick={() => void add()} disabled={busy} className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          افزودن
        </button>
      </div>
      {status && (
        <p role="status" className={`mt-3 rounded-xl px-3 py-2 text-xs ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}
