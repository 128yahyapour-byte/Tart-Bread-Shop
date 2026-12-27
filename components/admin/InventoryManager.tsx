"use client";

import { useState } from "react";
import { faNumber } from "@/lib/money";
import { useLiveData } from "@/components/admin/AdminLive";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { faNumber } from "@/lib/money";
import type { BakeSuggestion } from "@/lib/bake-suggest";

export type InventoryProduct = {
  id: string;
  name: string;
  slug: string;
  dailyStock: number;
  orderedToday: number;
  availableToday: boolean;
  waitingCount: number;
};

export default function InventoryManager({
  initialProducts,
  suggestions = {},
  todayLabel,
  loadError,
  productsCountLabel
}: {
  initialProducts: InventoryProduct[];
  suggestions?: Record<string, BakeSuggestion>;
  todayLabel: string;
  loadError: string | null;
  productsCountLabel: string;
}) {
  const [products, setProducts] = useLiveData(initialProducts);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const lowStockCount = products.filter((product) =>
    product.dailyStock > 0 && Math.max(0, product.dailyStock - product.orderedToday) <= 5
  ).length;
  const orderedTotal = products.reduce((sum, product) => sum + product.orderedToday, 0);

  async function save(product: InventoryProduct) {
    const raw = drafts[product.id] ?? String(product.dailyStock);
    const dailyStock = Number(raw);
    if (!Number.isInteger(dailyStock) || dailyStock < 0) {
      showAdminToast("err", "موجودی برنامه‌ریزی‌شده باید عددی صحیح و صفر یا بیشتر باشد.");
      return;
    }
    if (dailyStock === product.dailyStock || busy) return;

    setBusy(product.id);
    try {
      const response = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, dailyStock })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ برنامهٔ تولید ناموفق بود.");
      setProducts((current) => current.map((item) => item.id === product.id ? {
        ...item,
        dailyStock: result.dailyStock,
        waitingCount: Number(result.waitingNotified) > 0 ? 0 : item.waitingCount
      } : item));
      setDrafts((current) => {
        const next = { ...current };
        delete next[product.id];
        return next;
      });
      showAdminToast("ok", result.message ?? `برنامهٔ تولید «${product.name}» به‌روز شد.`);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "ذخیرهٔ برنامهٔ تولید ناموفق بود.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">تولید امروز</h1>
          <p className="mt-1 text-sm text-tart-muted">برنامهٔ پخت و سفارش‌های ثبت‌شده برای {todayLabel}</p>
        </div>
        <span className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold">{productsCountLabel} محصول فعال</span>
      </header>

      <div className="flex flex-wrap items-center gap-x-7 gap-y-3 rounded-2xl border border-tart-charcoal/8 bg-tart-charcoal px-5 py-4 text-white">
        <p><span className="block text-xs text-white/60">سفارش‌شدهٔ امروز</span><strong className="mt-1 block font-nums text-xl">{faNumber(orderedTotal)} عدد</strong></p>
        <span className="hidden h-9 w-px bg-white/15 sm:block" aria-hidden="true" />
        <p><span className="block text-xs text-white/60">نیازمند توجه</span><strong className="mt-1 block font-nums text-xl">{faNumber(lowStockCount)} محصول</strong></p>
        <p className="mr-auto max-w-md text-xs leading-6 text-white/65">صفر یعنی تولید نامحدود. هشدار موجودی کم برای ۵ عدد باقی‌مانده یا کمتر نمایش داده می‌شود.</p>
      </div>

      {loadError && <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">{loadError}</p>}

      <section aria-labelledby="inventory-table-title" className="overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-tart-charcoal/8 px-4 py-4 sm:px-5">
          <div>
            <h2 id="inventory-table-title" className="font-extrabold">برگهٔ تولید</h2>
            <p className="mt-1 text-xs text-tart-muted">تغییر برنامه فقط سقف تولید را عوض می‌کند؛ شمار سفارش‌های امروز حفظ می‌شود.</p>
          </div>
          <span className="text-xs text-tart-muted">{faNumber(products.length)} ردیف</span>
        </div>

        {products.length === 0 && !loadError ? (
          <div className="p-4">
            <AdminEmptyState
              title="محصول فعالی برای برنامه‌ریزی تولید وجود ندارد."
              description="برای دیدن محصولات در برگهٔ تولید، ابتدا یک محصول فعال در بخش محصولات بسازید."
              action={{ label: "افزودن محصول", href: "/admin/products/new" }}
            />
          </div>
        ) : products.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-tart-cream text-xs text-tart-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 text-right font-bold">محصول</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">پیشنهاد پخت امروز</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">برنامهٔ روزانه</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">سفارش‌شده</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">باقی‌مانده</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">در انتظار خبر</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">وضعیت</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">ذخیره</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tart-charcoal/6">
                {products.map((product) => {
                  const remaining = product.dailyStock > 0 ? Math.max(0, product.dailyStock - product.orderedToday) : -1;
                  const isLow = remaining >= 0 && remaining <= 5;
                  const draft = drafts[product.id] ?? String(product.dailyStock);
                  const changed = Number(draft) !== product.dailyStock;
                  let stateLabel = "موجودی کافی";
                  if (!product.availableToday) stateLabel = "امروز عرضه نمی‌شود";
                  else if (remaining === -1) stateLabel = "نامحدود";
                  else if (remaining === 0) stateLabel = "تمام‌شده";
                  else if (isLow) stateLabel = "رو به اتمام";
                  const tone = !product.availableToday || remaining === 0
                    ? "bg-tart-red/10 text-tart-red-dark"
                    : isLow
                      ? "bg-tart-gold/20 text-tart-brown"
                      : "bg-tart-green/10 text-tart-green";

                  return (
                    <tr key={product.id} className="hover:bg-tart-cream/50">
                      <th scope="row" className="px-4 py-3 text-right">
                        <span className="block font-bold">{product.name}</span>
                        <span dir="ltr" className="mt-0.5 block text-left font-latin text-[10px] font-normal text-tart-muted">{product.slug}</span>
                      </th>
                      <td className="px-4 py-3">
                        {suggestions[product.id]?.suggested ? (
                          <div className="space-y-1.5">
                            <strong className="block font-nums text-base text-tart-green">
                              {faNumber(suggestions[product.id].suggested as number)} عدد
                            </strong>
                            <button
                              type="button"
                              onClick={() => setDrafts((current) => ({ ...current, [product.id]: String(suggestions[product.id].suggested) }))}
                              title={suggestions[product.id].note}
                              className="min-h-9 rounded-full border border-tart-green/30 bg-white px-3 py-1.5 text-[11px] font-bold text-tart-green transition hover:bg-tart-green/5"
                            >
                              استفاده از این عدد
                            </button>
                          </div>
                        ) : (
                          <span
                            className="text-[11px] leading-5 text-tart-muted"
                            title={suggestions[product.id]?.note ?? "برای پیشنهاد پخت، فروش دو هفتهٔ گذشتهٔ همین روز هفته لازم است."}
                          >
                            دادهٔ کافی نیست
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <label className="flex max-w-40 items-center gap-2">
                          <span className="sr-only">برنامهٔ روزانهٔ {product.name}</span>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            dir="ltr"
                            value={draft}
                            onChange={(event) => setDrafts((current) => ({ ...current, [product.id]: event.target.value }))}
                            className="w-24 rounded-lg border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red"
                          />
                          <span className="text-xs text-tart-muted">عدد</span>
                        </label>
                      </td>
                      <td className="px-4 py-3 font-nums font-bold">{faNumber(product.orderedToday)}</td>
                      <td className="px-4 py-3">
                        <strong className={`font-nums text-base ${isLow ? "text-tart-red-dark" : "text-tart-charcoal"}`}>
                          {remaining === -1 ? "∞" : faNumber(remaining)}
                        </strong>
                        {product.dailyStock > 0 && product.orderedToday > product.dailyStock && <span className="mr-2 text-[10px] text-tart-red-dark">بیش از برنامه</span>}
                      </td>
                      <td className="px-4 py-3">
                        {product.waitingCount > 0 ? (
                          <span className="whitespace-nowrap rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                            {faNumber(product.waitingCount)} منتظر
                          </span>
                        ) : (
                          <span className="text-xs text-tart-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`whitespace-nowrap rounded-full px-3 py-1 text-[10px] font-bold ${tone}`}>{stateLabel}</span>
                      </td>
                      <td className="px-4 py-3 text-left">
                        <button
                          type="button"
                          disabled={!changed || busy !== null}
                          onClick={() => void save(product)}
                          className="min-h-9 rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white transition hover:bg-tart-red disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red"
                        >
                          {busy === product.id ? "ذخیره…" : "ذخیره"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
