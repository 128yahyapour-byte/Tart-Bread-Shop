"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { faNumber } from "@/lib/money";
import type { Bakery } from "@/lib/bakeries";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

export interface BakeryListItem {
  bakery: Bakery;
  todayLabel: string;
  todayHours: string;
  isOpenNow: boolean;
  productCount: number;
  outOfStock: number;
  licenseValid: boolean;
  pendingRequests: number;
}

interface ProductDraft {
  bread: string;
  name: string;
  wholesalePrice: string;
  stock: string;
  wholesaleCapacity: string;
}

interface HourDraft {
  open: boolean;
  start: string;
  end: string;
}

interface BakeryDraft {
  slug: string;
  name: string;
  owner: string;
  phone: string;
  address: string;
  neighborhood: string;
  healthId: string;
  healthExpiry: string;
  hours: Record<string, HourDraft>;
  products: ProductDraft[];
}

type Notice = { type: "ok" | "err"; text: string };

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-sm";
const labelClass = "mb-1 block text-xs font-bold text-[#4a423a]";

function normalizeSearch(value: string): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
}

function toDraft(bakery: Bakery): BakeryDraft {
  return {
    slug: bakery.slug,
    name: bakery.name,
    owner: bakery.owner,
    phone: bakery.phone,
    address: bakery.address,
    neighborhood: bakery.neighborhood,
    healthId: bakery.healthId,
    healthExpiry: bakery.healthExpiry,
    hours: Object.fromEntries(
      Object.entries(bakery.hours).map(([day, hours]) => [
        day,
        { open: Boolean(hours.open), start: hours.start ?? "", end: hours.end ?? "" }
      ])
    ),
    products: bakery.products.map((product) => ({
      bread: product.bread,
      name: product.name,
      wholesalePrice: String(product.wholesalePrice),
      stock: String(product.stock),
      wholesaleCapacity: String(product.wholesaleCapacity)
    }))
  };
}

function emptyDraft(
  dayOptions: { id: string; label: string }[],
  breadOptions: { id: string; label: string }[]
): BakeryDraft {
  const firstBread = breadOptions[0];
  return {
    slug: "",
    name: "",
    owner: "",
    phone: "",
    address: "",
    neighborhood: "",
    healthId: "",
    healthExpiry: "",
    hours: Object.fromEntries(
      dayOptions.map((day) => [day.id, { open: day.id !== "jome", start: "06:00", end: "21:00" }])
    ),
    products: [
      {
        bread: firstBread?.id ?? "tannouri",
        name: firstBread?.label ?? "",
        wholesalePrice: "",
        stock: "0",
        wholesaleCapacity: "0"
      }
    ]
  };
}

export default function BakeriesManager({
  initialItems,
  loadError,
  pendingError,
  breadOptions,
  dayOptions
}: {
  initialItems: BakeryListItem[];
  loadError: string;
  pendingError: string;
  breadOptions: { id: string; label: string }[];
  dayOptions: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [outOnly, setOutOnly] = useState(false);
  const [draft, setDraft] = useState<BakeryDraft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [formNotice, setFormNotice] = useState<Notice | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const openCount = items.filter((item) => item.isOpenNow).length;
  const outCount = items.reduce((sum, item) => sum + item.outOfStock, 0);
  const needle = normalizeSearch(search);
  const filtered = items.filter((item) => {
    if (openOnly && !item.isOpenNow) return false;
    if (outOnly && item.outOfStock === 0) return false;
    if (!needle) return true;
    const bakery = item.bakery;
    return [bakery.name, bakery.owner, bakery.neighborhood, bakery.address, bakery.healthId, bakery.phone, bakery.slug].some(
      (value) => normalizeSearch(value).includes(needle)
    );
  });

  function startNew() {
    setNotice(null);
    setFormNotice(null);
    setIsNew(true);
    setDraft(emptyDraft(dayOptions, breadOptions));
  }

  function startEdit(bakery: Bakery) {
    setNotice(null);
    setFormNotice(null);
    setIsNew(false);
    setDraft(toDraft(bakery));
  }

  function closeEditor() {
    if (busy) return;
    setDraft(null);
    setFormNotice(null);
  }

  function updateField(key: keyof BakeryDraft, value: string) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  function updateHour(day: string, patch: Partial<HourDraft>) {
    setDraft((current) => {
      if (!current) return current;
      const hours = current.hours[day] ?? { open: false, start: "", end: "" };
      return { ...current, hours: { ...current.hours, [day]: { ...hours, ...patch } } };
    });
  }

  function updateProduct(index: number, patch: Partial<ProductDraft>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            products: current.products.map((product, position) =>
              position === index ? { ...product, ...patch } : product
            )
          }
        : current
    );
  }

  function changeProductBread(index: number, breadId: string) {
    const label = breadOptions.find((option) => option.id === breadId)?.label ?? "";
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        products: current.products.map((product, position) => {
          if (position !== index) return product;
          return { ...product, bread: breadId, name: product.name.trim() ? product.name : label };
        })
      };
    });
  }

  function addProductRow() {
    const firstBread = breadOptions[0];
    setDraft((current) =>
      current
        ? {
            ...current,
            products: [
              ...current.products,
              {
                bread: firstBread?.id ?? "tannouri",
                name: firstBread?.label ?? "",
                wholesalePrice: "",
                stock: "0",
                wholesaleCapacity: "0"
              }
            ]
          }
        : current
    );
  }

  function removeProductRow(index: number) {
    setDraft((current) =>
      current ? { ...current, products: current.products.filter((_, position) => position !== index) } : current
    );
  }

  function payload(current: BakeryDraft) {
    return {
      bakery: {
        slug: current.slug.trim().toLowerCase(),
        name: current.name,
        owner: current.owner,
        phone: current.phone,
        address: current.address,
        neighborhood: current.neighborhood,
        healthId: current.healthId,
        healthExpiry: current.healthExpiry,
        hours: Object.fromEntries(
          Object.entries(current.hours).map(([day, hours]) => [
            day,
            { open: hours.open, start: hours.open ? hours.start : "", end: hours.open ? hours.end : "" }
          ])
        ),
        products: current.products.map((product) => ({
          bread: product.bread,
          name: product.name,
          wholesalePrice: product.wholesalePrice,
          stock: product.stock,
          wholesaleCapacity: product.wholesaleCapacity
        }))
      }
    };
  }

  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    setFormNotice(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/bakeries", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload(draft))
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setFormNotice({ type: "err", text: result.message ?? "ذخیرهٔ نانوایی انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "اطلاعات نانوایی ذخیره شد." });
      setDraft(null);
      router.refresh();
    } catch {
      setFormNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  async function removeBakery(item: BakeryListItem) {
    if (busy) return;
    if (!(await confirmAction(`نانوایی «${item.bakery.name}» از فهرست کاشمر حذف شود؟`))) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/bakeries", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: item.bakery.slug })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNotice({ type: "err", text: result.message ?? "حذف نانوایی انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "نانوایی از فهرست حذف شد." });
      if (draft?.slug === item.bakery.slug) setDraft(null);
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">نانوایی‌های کاشمر</h1>
          <p className="mt-1 text-xs leading-6 text-tart-muted">
            فهرست نانوایی‌های طرف قرارداد عمده‌فروشی (B2B)، ساعت کاری امروز، موجودی محصولات و درخواست‌های عمدهٔ در انتظار؛ ویرایش‌ها در فایل data/bakeries.json ذخیره می‌شوند.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          disabled={Boolean(loadError) || busy}
          className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          افزودن نانوایی
        </button>
      </div>

      {notice && (
        <p role={notice.type === "ok" ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-xs leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {notice.text}
        </p>
      )}

      {loadError ? (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-5 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
              <p className="text-xs text-tart-muted">نانوایی‌های باز امروز</p>
              <p className="mt-1 font-nums text-2xl font-extrabold text-tart-green">{faNumber(openCount)}</p>
              <p className="mt-1 text-[11px] text-tart-muted">از {faNumber(items.length)} نانوایی فهرست</p>
            </div>
            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
              <p className="text-xs text-tart-muted">محصولات ناموجود</p>
              <p className="mt-1 font-nums text-2xl font-extrabold text-tart-red-dark">{faNumber(outCount)}</p>
              <p className="mt-1 text-[11px] text-tart-muted">در همهٔ نانوایی‌های کاشمر</p>
            </div>
            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
              <p className="text-xs text-tart-muted">درخواست‌های عمدهٔ در انتظار</p>
              <p className="mt-1 font-nums text-2xl font-extrabold text-tart-brown">{faNumber(items.reduce((sum, item) => sum + item.pendingRequests, 0))}</p>
              <p className="mt-1 text-[11px] text-tart-muted">در انتظار بررسی مدیر</p>
            </div>
          </div>

          {pendingError && (
            <p role="status" className="rounded-xl bg-tart-gold/15 px-4 py-3 text-xs leading-6 text-tart-brown">
              {pendingError}
            </p>
          )}

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-56 flex-1">
                <span className={labelClass}>جست‌وجوی نانوایی</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="نام، صاحب، محله، نشانی، تلفن یا شناسهٔ بهداشتی"
                  className={inputClass}
                />
              </label>
              <div className="flex flex-wrap gap-2 pb-0.5">
                <button
                  type="button"
                  aria-pressed={openOnly}
                  onClick={() => setOpenOnly((value) => !value)}
                  className={`rounded-full border px-4 py-2 text-xs font-bold transition ${openOnly ? "border-tart-green bg-tart-green text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-green/50"}`}
                >
                  باز است
                </button>
                <button
                  type="button"
                  aria-pressed={outOnly}
                  onClick={() => setOutOnly((value) => !value)}
                  className={`rounded-full border px-4 py-2 text-xs font-bold transition ${outOnly ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                >
                  محصول ناموجود
                </button>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-8 text-center text-xs leading-6 text-tart-muted">
              {items.length === 0
                ? "هنوز نانوایی‌ای در فهرست کاشمر نیست؛ با «افزودن نانوایی» نخستین نانوایی را ثبت کنید."
                : "نانوایی‌ای با این جست‌وجو و فیلتر پیدا نشد؛ جست‌وجو را پاک کنید یا فیلترها را بردارید."}
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white md:block">
                <table className="w-full text-right text-xs">
                  <thead className="bg-tart-cream text-[11px] text-tart-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-bold">نام نانوایی</th>
                      <th scope="col" className="px-4 py-3 font-bold">محله</th>
                      <th scope="col" className="px-4 py-3 font-bold">ساعت کاری امروز</th>
                      <th scope="col" className="px-4 py-3 font-bold">وضعیت</th>
                      <th scope="col" className="px-4 py-3 font-bold">تعداد محصولات</th>
                      <th scope="col" className="px-4 py-3 font-bold">هشدار موجودی</th>
                      <th scope="col" className="px-4 py-3 font-bold">درخواست‌های عمده</th>
                      <th scope="col" className="px-4 py-3 font-bold">اقدام</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <tr key={item.bakery.slug} className="border-t border-tart-charcoal/6 align-top">
                        <td className="px-4 py-3">
                          <a href={`/admin/bakeries/${encodeURIComponent(item.bakery.slug)}`} className="font-extrabold hover:text-tart-red-dark">
                            {item.bakery.name}
                          </a>
                          <p className="mt-1 text-[10px] text-tart-muted">
                            صاحب: {item.bakery.owner}
                            <span dir="ltr" className="mr-2 font-latin">{item.bakery.slug}</span>
                          </p>
                          {!item.licenseValid && (
                            <span className="mt-1 inline-block rounded-full bg-tart-red/8 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">مجوز بهداشتی منقضی</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-tart-muted">{item.bakery.neighborhood}</td>
                        <td className="px-4 py-3">
                          {item.todayLabel} · {item.todayHours}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${item.isOpenNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
                            {item.isOpenNow ? "باز" : "بسته"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-nums font-bold">{faNumber(item.productCount)}</td>
                        <td className="px-4 py-3">
                          {item.outOfStock > 0 ? (
                            <span className="whitespace-nowrap rounded-full bg-tart-red/10 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark">
                              {faNumber(item.outOfStock)} ناموجود
                            </span>
                          ) : (
                            <span className="whitespace-nowrap rounded-full bg-tart-green/10 px-2.5 py-1 text-[10px] font-bold text-tart-green">همه موجود</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <a
                            href={`/admin/bakeries/${encodeURIComponent(item.bakery.slug)}`}
                            className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${item.pendingRequests > 0 ? "bg-tart-gold/20 text-tart-brown" : "bg-tart-cream text-tart-muted"}`}
                          >
                            {item.pendingRequests > 0 ? `${faNumber(item.pendingRequests)} در انتظار` : "—"}
                          </a>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(item.bakery)}
                              className="rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
                            >
                              ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeBakery(item)}
                              disabled={busy}
                              className="rounded-full border border-tart-red/30 bg-white px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-40"
                            >
                              حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-3 md:hidden">
                {filtered.map((item) => (
                  <li key={item.bakery.slug} className="rounded-2xl border border-tart-charcoal/6 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a href={`/admin/bakeries/${encodeURIComponent(item.bakery.slug)}`} className="text-base font-extrabold hover:text-tart-red-dark">
                          {item.bakery.name}
                        </a>
                        <p className="mt-1 text-[11px] text-tart-muted">صاحب: {item.bakery.owner} · {item.bakery.neighborhood}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${item.isOpenNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
                        {item.isOpenNow ? "باز" : "بسته"}
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-xl bg-tart-cream p-2.5">
                        <dt className="text-tart-muted">ساعت کاری امروز</dt>
                        <dd className="mt-1 font-bold">{item.todayLabel} · {item.todayHours}</dd>
                      </div>
                      <div className="rounded-xl bg-tart-cream p-2.5">
                        <dt className="text-tart-muted">موجودی محصولات</dt>
                        <dd className="mt-1 font-bold">
                          {item.outOfStock > 0 ? `${faNumber(item.outOfStock)} ناموجود از ${faNumber(item.productCount)}` : `${faNumber(item.productCount)} محصول، همه موجود`}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-tart-cream p-2.5">
                        <dt className="text-tart-muted">درخواست‌های عمده</dt>
                        <dd className="mt-1 font-bold">{item.pendingRequests > 0 ? `${faNumber(item.pendingRequests)} در انتظار` : "در انتظاری نیست"}</dd>
                      </div>
                      <div className="rounded-xl bg-tart-cream p-2.5">
                        <dt className="text-tart-muted">مجوز بهداشتی</dt>
                        <dd className="mt-1 font-bold">{item.licenseValid ? "معتبر" : "منقضی"}</dd>
                      </div>
                    </dl>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(item.bakery)}
                        className="flex-1 rounded-full border border-tart-charcoal/10 bg-white px-3 py-2 text-[11px] font-bold"
                      >
                        ویرایش
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeBakery(item)}
                        disabled={busy}
                        className="flex-1 rounded-full border border-tart-red/30 bg-white px-3 py-2 text-[11px] font-bold text-tart-red-dark disabled:opacity-40"
                      >
                        حذف
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {draft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNew ? "افزودن نانوایی تازه" : `ویرایش ${draft.name}`}
          className="fixed inset-0 z-50 flex justify-start bg-tart-charcoal/60"
          onClick={closeEditor}
        >
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-tart-cream shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
              className="flex min-h-full flex-col"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-tart-charcoal/8 bg-tart-cream/95 px-4 py-3 backdrop-blur sm:px-6">
                <h2 className="text-base font-extrabold">{isNew ? "افزودن نانوایی تازه" : `ویرایش ${draft.name || "نانوایی"}`}</h2>
                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="بستن فرم"
                  className="grid h-9 w-9 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold"
                >
                  ×
                </button>
              </div>

              <div className="space-y-5 p-4 sm:p-6">
                <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-4" aria-labelledby="bakery-info-title">
                  <h3 id="bakery-info-title" className="mb-3 text-sm font-extrabold">مشخصات نانوایی</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className={labelClass}>نامک (نشانی صفحهٔ /b2b)</span>
                      {isNew ? (
                        <input
                          dir="ltr"
                          value={draft.slug}
                          onChange={(event) => updateField("slug", event.target.value)}
                          placeholder="مثلاً nane-taze"
                          className={`${inputClass} font-latin`}
                        />
                      ) : (
                        <span dir="ltr" className="block rounded-xl bg-tart-cream px-3 py-2 font-latin text-sm text-tart-muted">
                          {draft.slug}
                        </span>
                      )}
                    </label>
                    <label className="block">
                      <span className={labelClass}>نام نانوایی</span>
                      <input value={draft.name} onChange={(event) => updateField("name", event.target.value)} maxLength={150} className={inputClass} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>نام صاحب نانوایی</span>
                      <input value={draft.owner} onChange={(event) => updateField("owner", event.target.value)} maxLength={120} className={inputClass} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>شمارهٔ تلفن</span>
                      <input
                        dir="ltr"
                        inputMode="tel"
                        value={draft.phone}
                        onChange={(event) => updateField("phone", event.target.value)}
                        placeholder="05155251234"
                        className={`${inputClass} text-left`}
                      />
                    </label>
                    <label className="block">
                      <span className={labelClass}>محله</span>
                      <input value={draft.neighborhood} onChange={(event) => updateField("neighborhood", event.target.value)} maxLength={120} className={inputClass} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>شناسهٔ بهداشتی</span>
                      <input value={draft.healthId} onChange={(event) => updateField("healthId", event.target.value)} maxLength={40} className={inputClass} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>تاریخ انقضای مجوز بهداشتی (شمسی)</span>
                      <JalaliDatePicker
                        value={draft.healthExpiry}
                        onChange={(date) => updateField("healthExpiry", date)}
                        className={`${inputClass} text-left font-nums`}
                        ariaLabel="تاریخ انقضای مجوز بهداشتی"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className={labelClass}>نشانی</span>
                      <textarea
                        value={draft.address}
                        onChange={(event) => updateField("address", event.target.value)}
                        maxLength={500}
                        rows={2}
                        className={inputClass}
                      />
                    </label>
                  </div>
                </section>

                <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-4" aria-labelledby="bakery-hours-title">
                  <h3 id="bakery-hours-title" className="mb-1 text-sm font-extrabold">ساعت‌های هفته</h3>
                  <p className="mb-3 text-[11px] leading-6 text-tart-muted">ساعت‌ها به وقت تهران است؛ روز بسته زمان شروع و پایان نمی‌خواهد.</p>
                  <div className="space-y-2">
                    {dayOptions.map((day) => {
                      const hours = draft.hours[day.id] ?? { open: false, start: "", end: "" };
                      return (
                        <div key={day.id} className="grid grid-cols-2 items-center gap-2 rounded-xl bg-tart-cream p-2.5 sm:grid-cols-[72px_84px_1fr_1fr]">
                          <span className="text-xs font-bold">{day.label}</span>
                          <label className="flex items-center gap-1.5 text-[11px] font-bold">
                            <input
                              type="checkbox"
                              checked={hours.open}
                              onChange={(event) =>
                                updateHour(day.id, {
                                  open: event.target.checked,
                                  start: event.target.checked ? hours.start || "06:00" : "",
                                  end: event.target.checked ? hours.end || "21:00" : ""
                                })
                              }
                              className="h-4 w-4 accent-tart-red"
                            />
                            باز
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[10px] text-tart-muted">شروع</span>
                            <input
                              type="time"
                              dir="ltr"
                              disabled={!hours.open}
                              value={hours.start}
                              onChange={(event) => updateHour(day.id, { start: event.target.value })}
                              className={`${inputClass} py-1.5 text-left text-xs disabled:opacity-40`}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[10px] text-tart-muted">پایان</span>
                            <input
                              type="time"
                              dir="ltr"
                              disabled={!hours.open}
                              value={hours.end}
                              onChange={(event) => updateHour(day.id, { end: event.target.value })}
                              className={`${inputClass} py-1.5 text-left text-xs disabled:opacity-40`}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-4" aria-labelledby="bakery-products-title">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 id="bakery-products-title" className="text-sm font-extrabold">محصولات و موجودی روز</h3>
                      <p className="mt-1 text-[11px] leading-6 text-tart-muted">قیمت عمده، موجودی روز و ظرفیت عمده‌فروشی هر نان؛ دست‌کم یک محصول لازم است.</p>
                    </div>
                    <button
                      type="button"
                      onClick={addProductRow}
                      className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
                    >
                      افزودن محصول
                    </button>
                  </div>
                  <div className="space-y-3">
                    {draft.products.map((product, index) => (
                      <div key={index} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-3">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="block">
                            <span className={labelClass}>نوع نان</span>
                            <select
                              value={product.bread}
                              onChange={(event) => changeProductBread(index, event.target.value)}
                              className={inputClass}
                            >
                              {breadOptions.map((option) => (
                                <option key={option.id} value={option.id}>{option.label}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className={labelClass}>نام نان</span>
                            <input
                              value={product.name}
                              onChange={(event) => updateProduct(index, { name: event.target.value })}
                              maxLength={100}
                              className={inputClass}
                            />
                          </label>
                          <label className="block">
                            <span className={labelClass}>قیمت عمده (تومان)</span>
                            <input
                              dir="ltr"
                              inputMode="numeric"
                              value={product.wholesalePrice}
                              onChange={(event) => updateProduct(index, { wholesalePrice: event.target.value })}
                              className={`${inputClass} text-left font-nums`}
                            />
                          </label>
                          <label className="block">
                            <span className={labelClass}>موجودی روز</span>
                            <input
                              dir="ltr"
                              inputMode="numeric"
                              value={product.stock}
                              onChange={(event) => updateProduct(index, { stock: event.target.value })}
                              className={`${inputClass} text-left font-nums`}
                            />
                          </label>
                          <label className="block">
                            <span className={labelClass}>ظرفیت عمده‌فروشی</span>
                            <input
                              dir="ltr"
                              inputMode="numeric"
                              value={product.wholesaleCapacity}
                              onChange={(event) => updateProduct(index, { wholesaleCapacity: event.target.value })}
                              className={`${inputClass} text-left font-nums`}
                            />
                          </label>
                          <div className="flex items-end justify-end">
                            <button
                              type="button"
                              onClick={() => removeProductRow(index)}
                              className="rounded-full border border-tart-red/30 bg-white px-4 py-2 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8"
                            >
                              حذف ردیف محصول
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {formNotice && (
                  <p role={formNotice.type === "ok" ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-xs leading-6 ${formNotice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
                    {formNotice.text}
                  </p>
                )}
              </div>

              <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-2 border-t border-tart-charcoal/8 bg-tart-cream/95 px-4 py-3 backdrop-blur sm:px-6">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={busy}
                  className="rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold disabled:opacity-50"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "در حال ذخیره…" : isNew ? "افزودن نانوایی" : "ذخیرهٔ نانوایی"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
