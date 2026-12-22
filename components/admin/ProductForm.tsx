import { confirmAction } from "@/components/admin/AdminConfirm";

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Category {
  id: string;
  name: string;
}

export default function ProductForm({
  product,
  categories
}: {
  product?: any;
  categories: Category[];
}) {
  const router = useRouter();
  const isNew = !product;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [form, setForm] = useState({
    name: product?.name ?? "",
    unit: product?.unit ?? "",
    slug: product?.slug ?? "",
    categoryId: product?.category_id ?? "",
    short_description: product?.short_description ?? "",
    description: product?.description ?? "",
    ingredients: product?.ingredients ?? "",
    pieces_count: product?.pieces_count ?? "",
    price: product?.price ?? 0,
    compare_price: product?.compare_price ?? "",
    cost_price: product?.cost_price ?? "",
    health_id: product?.health_id ?? "دارای شناسهٔ بهداشتی",
    weight_grams: product?.weight_grams ?? "",
    daily_stock: product?.daily_stock ?? 0,
    min_order_qty: product?.min_order_qty ?? 1,
    max_order_qty: product?.max_order_qty ?? 20,
    meta_title: product?.meta_title ?? "",
    meta_description: product?.meta_description ?? "",
    is_active: product?.is_active ?? true,
    is_featured: product?.is_featured ?? false,
    is_new: product?.is_new ?? false,
    is_popular: product?.is_popular ?? false,
    is_available_today: product?.is_available_today ?? true
  });

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";
  const set = (key: string, value: unknown) => setForm((prev) => ({ ...prev, [key]: value }));

  async function save() {
    setBusy(true);
    setStatus(null);
    const url = isNew ? "/api/admin/products" : `/api/admin/products/${product.id}`;
    const response = await fetch(url, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        unit: form.unit,
        slug: form.slug,
        categoryId: form.categoryId || null,
        short_description: form.short_description,
        description: form.description,
        ingredients: form.ingredients,
        pieces_count: form.pieces_count || null,
        price: form.price,
        compare_price: form.compare_price || null,
        cost_price: form.cost_price || null,
        health_id: form.health_id,
        weight_grams: form.weight_grams || null,
        daily_stock: form.daily_stock,
        min_order_qty: form.min_order_qty,
        max_order_qty: form.max_order_qty,
        meta_title: form.meta_title,
        meta_description: form.meta_description,
        is_active: form.is_active,
        is_featured: form.is_featured,
        is_new: form.is_new,
        is_popular: form.is_popular,
        is_available_today: form.is_available_today
      })
    });
    const result = await response.json();
    setBusy(false);
    if (!result.ok) {
      setStatus({ type: "err", text: result.message });
      return;
    }
    if (isNew) {
      router.push(`/admin/products/${result.id}`);
      router.refresh();
    } else {
      setStatus({ type: "ok", text: result.message });
      router.refresh();
    }
  }

  async function deactivate() {
    if (!product) return;
    const reason = deactivateReason.trim();
    if (reason.length < 2) {
      setStatus({ type: "err", text: "دلیل غیرفعال‌سازی محصول را بنویسید." });
      return;
    }
    if (!(await confirmAction(`محصول «${product.name}» با این دلیل غیرفعال شود؟\n«${reason}»\nتاریخچهٔ سفارش‌ها و عکس‌ها می‌ماند.`))) return;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "غیرفعال‌سازی محصول ناموفق بود." });
        return;
      }
      router.push("/admin/products");
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  const checkboxes: [string, string][] = [
    ["is_active", "نمایش در سایت (فعال)"],
    ["is_featured", "ویژهٔ صفحهٔ اصلی"],
    ["is_new", "برچسب «جدید»"],
    ["is_popular", "برچسب «محبوب»"],
    ["is_available_today", "امروز موجود است"]
  ];

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="space-y-5"
    >
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-4 text-base font-extrabold">اطلاعات پایه</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>نام محصول</span>
            <input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputClass} required />
          </label>
          <label className="block">
            <span className={labelClass}>واحد فروش</span>
            <select value={form.unit} onChange={(e) => set("unit", e.target.value)} className={inputClass}>
              <option value="">انتخاب واحد…</option>
              <option value="بسته">بسته</option>
              <option value="عدد">عدد</option>
              <option value="کیلو">کیلو</option>
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>نشانی (خالی = خودکار از نام)</span>
            <input dir="ltr" value={form.slug} onChange={(e) => set("slug", e.target.value)} className={`${inputClass} text-left`} placeholder="tanoori" />
          </label>
          <label className="block">
            <span className={labelClass}>دسته</span>
            <select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)} className={inputClass}>
              <option value="">بدون دسته</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>شناسهٔ بهداشتی</span>
            <input value={form.health_id} onChange={(e) => set("health_id", e.target.value)} className={inputClass} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>توضیح کوتاه (حداکثر ۳۰۰ نویسه)</span>
            <input maxLength={300} value={form.short_description} onChange={(e) => set("short_description", e.target.value)} className={inputClass} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>توضیح کامل</span>
            <textarea rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} className={inputClass} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>ترکیبات (فقط مواد اولیه، بدون پیشنهاد وعده)</span>
            <textarea rows={2} value={form.ingredients} onChange={(e) => set("ingredients", e.target.value)} className={inputClass} placeholder="آرد گندم کامل، آب، خمیرمایه، نمک" />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-4 text-base font-extrabold">قیمت و موجودی (تومان)</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block">
            <span className={labelClass}>قیمت (۰ = قیمت روز تماس)</span>
            <input type="number" min={0} dir="ltr" value={form.price} onChange={(e) => set("price", Number(e.target.value))} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>قیمت قبل از تخفیف (اختیاری)</span>
            <input type="number" min={0} dir="ltr" value={form.compare_price} onChange={(e) => set("compare_price", e.target.value)} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>قیمت تمام‌شده (فقط مدیر)</span>
            <input type="number" min={0} dir="ltr" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>سقف موجودی روزانه (۰ = نامحدود)</span>
            <input type="number" min={0} dir="ltr" value={form.daily_stock} onChange={(e) => set("daily_stock", Number(e.target.value))} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>حداقل تعداد سفارش</span>
            <input type="number" min={1} dir="ltr" value={form.min_order_qty} onChange={(e) => set("min_order_qty", Number(e.target.value))} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>حداکثر تعداد سفارش</span>
            <input type="number" min={1} dir="ltr" value={form.max_order_qty} onChange={(e) => set("max_order_qty", Number(e.target.value))} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>وزن (گرم)</span>
            <input type="number" min={0} dir="ltr" value={form.weight_grams} onChange={(e) => set("weight_grams", e.target.value)} className={`${inputClass} text-left font-nums`} />
          </label>
          <label className="block">
            <span className={labelClass}>تعداد در بسته (اختیاری)</span>
            <input type="number" min={1} dir="ltr" value={form.pieces_count} onChange={(e) => set("pieces_count", e.target.value)} className={`${inputClass} text-left font-nums`} placeholder="مثلاً ۴" />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-4 text-base font-extrabold">نمایش و سئو</h2>
        <div className="mb-4 flex flex-wrap gap-4">
          {checkboxes.map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={Boolean(form[key as keyof typeof form])}
                onChange={(e) => set(key, e.target.checked)}
                className="h-4 w-4"
              />
              {label}
            </label>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>عنوان سئو</span>
            <input value={form.meta_title} onChange={(e) => set("meta_title", e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>توضیح سئو</span>
            <input value={form.meta_description} onChange={(e) => set("meta_description", e.target.value)} className={inputClass} />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
          {busy ? "…" : isNew ? "ایجاد محصول" : "ذخیرهٔ تغییرات"}
        </button>
        <button type="button" onClick={() => router.push("/admin/products")} className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold transition hover:bg-white">
          بازگشت
        </button>
        {!isNew && product?.is_active && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowDeactivate((prev) => !prev);
              setStatus(null);
            }}
            className="mr-auto rounded-full border border-tart-red/25 px-6 py-3 text-sm font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-60"
          >
            غیرفعال‌سازی محصول
          </button>
        )}
      </div>

      {!isNew && product?.is_active && showDeactivate && (
        <div className="rounded-2xl border border-tart-red/20 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-1 text-base font-extrabold text-tart-red-dark">غیرفعال‌سازی با دلیل</h2>
          <p className="mb-3 text-xs leading-6 text-tart-muted">محصول از فروشگاه و فهرست امروز کنار می‌رود، اما سفارش‌ها و عکس‌هایش حفظ می‌شوند و بعداً از بخش «غیرفعال‌ها» قابل بازگردانی است.</p>
          <label className="block">
            <span className={labelClass}>دلیل غیرفعال‌سازی</span>
            <textarea
              rows={2}
              maxLength={500}
              value={deactivateReason}
              onChange={(event) => setDeactivateReason(event.target.value)}
              className={inputClass}
              placeholder="مثلاً توقف تولید یا پایان فصل"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void deactivate()}
              className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
            >
              {busy ? "…" : "تأیید و غیرفعال‌سازی"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setShowDeactivate(false);
                setDeactivateReason("");
                setStatus(null);
              }}
              className="rounded-full border border-tart-charcoal/10 px-5 py-2.5 text-xs font-bold transition hover:bg-tart-cream disabled:opacity-60"
            >
              انصراف
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
