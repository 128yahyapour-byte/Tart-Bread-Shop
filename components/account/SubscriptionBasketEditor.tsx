"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { formatToman, faNumber } from "@/lib/money";
import type { SubscriptionProductOption } from "@/components/account/SubscriptionSetup";

/**
 * سبد اشتراک فعال: نمایش سبد فعلی و باز کردن ویرایشگر برای افزودن/حذف نان و
 * تغییر تعداد، بدون تغییر روز، دوره، بازه یا روش تحویل. ذخیره از دورهٔ بعد اعمال می‌شود.
 */
export default function SubscriptionBasketEditor({
  subscriptionId,
  cadenceLabel,
  products,
  initialQuantities,
  children
}: {
  subscriptionId: string;
  cadenceLabel: string;
  products: SubscriptionProductOption[];
  initialQuantities: Record<string, number>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const chosen = products.flatMap((product) => {
    const qty = quantities[product.id] ?? 0;
    return qty > 0 ? [{ product, qty }] : [];
  });

  function startEditing() {
    setQuantities({ ...initialQuantities });
    setError("");
    setNotice("");
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setError("");
  }

  function maxFor(product: SubscriptionProductOption): number {
    const stockCap = product.remaining >= 0 ? product.remaining : 99;
    return Math.max(0, Math.min(product.maxQty, stockCap));
  }

  function changeQuantity(product: SubscriptionProductOption, direction: 1 | -1) {
    if (!product.available) return;
    setError("");
    setNotice("");
    setQuantities((current) => {
      const currentQty = current[product.id] ?? 0;
      const max = maxFor(product);
      if (direction === 1) {
        if (currentQty >= max) return current;
        const next = currentQty === 0 ? Math.min(product.minQty, max) : Math.min(currentQty + 1, max);
        return { ...current, [product.id]: next };
      }
      if (currentQty <= 0) return current;
      const next = currentQty <= product.minQty ? 0 : currentQty - 1;
      const copy = { ...current };
      if (next === 0) delete copy[product.id];
      else copy[product.id] = next;
      return copy;
    });
  }

  async function save() {
    if (busy) return;
    if (!chosen.length) {
      setError("حداقل یک نان برای اشتراک انتخاب کنید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/account/subscriptions/${encodeURIComponent(subscriptionId)}/basket`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: chosen.map((entry) => ({ productId: entry.product.id, qty: entry.qty }))
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.message ?? "ذخیرهٔ سبد اشتراک انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setNotice(result.message ?? "سبد اشتراک ذخیره شد؛ از دورهٔ بعد اعمال می‌شود.");
      setEditing(false);
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-tart-charcoal/8 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-extrabold">سبد {cadenceLabel}</h4>
        {!editing ? (
          <button
            type="button"
            onClick={startEditing}
            aria-expanded={false}
            className="min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
          >
            ویرایش سبد
          </button>
        ) : (
          <button
            type="button"
            onClick={cancelEditing}
            disabled={busy}
            aria-expanded={true}
            className="min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
          >
            انصراف از ویرایش
          </button>
        )}
      </div>

      {notice && !editing && (
        <p role="status" className="mt-3 rounded-xl bg-tart-green/10 px-4 py-3 text-xs leading-6 text-tart-green">
          {notice}
        </p>
      )}

      {editing ? (
        <div className="mt-3 space-y-3">
          <p className="text-xs leading-6 text-tart-muted">
            روز، دوره، بازه و روش تحویل تغییر نمی‌کند؛ سبد جدید از دورهٔ بعد اعمال می‌شود. موجودی و حداقل/حداکثر هر نان مثل ساخت اشتراک بررسی می‌شود.
          </p>

          {products.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 p-5 text-center text-xs leading-6 text-tart-muted">
              محصول فعالی برای انتخاب در سبد اشتراک نیست.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const qty = quantities[product.id] ?? 0;
                const max = maxFor(product);
                return (
                  <article
                    key={product.id}
                    className={`flex flex-col gap-3 rounded-xl border p-3 transition ${qty > 0 ? "border-tart-red/40 bg-tart-red/5" : "border-tart-charcoal/6 bg-white"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-sm font-extrabold">{product.name}</h5>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${product.available ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"}`}>
                        {product.stockLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-nums text-xs text-tart-red-dark">{formatToman(product.price, false)}</strong>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`کاهش تعداد ${product.name}`}
                          disabled={qty === 0 || busy}
                          onClick={() => changeQuantity(product, -1)}
                          className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                        >
                          −
                        </button>
                        <span className="min-w-8 text-center font-nums text-sm font-extrabold">{qty > 0 ? faNumber(qty) : "۰"}</span>
                        <button
                          type="button"
                          aria-label={`افزایش تعداد ${product.name}`}
                          disabled={!product.available || qty >= max || busy}
                          onClick={() => changeQuantity(product, 1)}
                          className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    {!product.available && (
                      <p className="text-[11px] text-tart-muted">{product.stockLabel}؛ فعلاً قابل انتخاب نیست.</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-tart-muted">{faNumber(chosen.length)} نان انتخاب شده</span>
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy}
              className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-60"
            >
              {busy ? "در حال ذخیره…" : "ذخیرهٔ سبد"}
            </button>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
