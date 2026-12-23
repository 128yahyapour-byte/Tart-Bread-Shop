"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatToman, faNumber } from "@/lib/money";
import {
  SUBSCRIPTION_CADENCES,
  SUBSCRIPTION_CADENCE_CHOICE_LABELS,
  subscriptionCadenceLabel,
  type SubscriptionCadence
} from "@/lib/subscription-cadence";

export interface SubscriptionProductOption {
  id: string;
  name: string;
  price: number;
  remaining: number;
  available: boolean;
  minQty: number;
  maxQty: number;
  stockLabel: string;
}

export interface SubscriptionZoneOption {
  id: string;
  name: string;
  baseCost: number;
  freeDeliveryThreshold: number | null;
}

const methodLabels: Record<"pickup" | "courier", string> = {
  pickup: "تحویل حضوری از مجتمع",
  courier: "ارسال با پیک در کاشمر"
};

/** فرم ساخت اشتراک نان: دورهٔ هفتگی/ماهانه، روز، بازه، روش تحویل و سبد نان. */
export default function SubscriptionSetup({
  weekdays,
  slots,
  products,
  zones,
  defaultWeekday,
  defaultDayOfMonth
}: {
  weekdays: readonly string[];
  slots: readonly string[];
  products: SubscriptionProductOption[];
  zones: SubscriptionZoneOption[];
  defaultWeekday: number;
  defaultDayOfMonth: number;
}) {
  const router = useRouter();
  const [cadence, setCadence] = useState<SubscriptionCadence>("weekly");
  const [weekday, setWeekday] = useState(defaultWeekday);
  const [dayOfMonth, setDayOfMonth] = useState(Math.min(31, Math.max(1, defaultDayOfMonth)));
  const [slot, setSlot] = useState("");
  const [method, setMethod] = useState<"pickup" | "courier">("pickup");
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [address, setAddress] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const chosen = useMemo(
    () =>
      Object.entries(quantities)
        .filter(([, qty]) => qty > 0)
        .map(([productId, qty]) => ({ product: productById.get(productId), qty }))
        .filter((entry): entry is { product: SubscriptionProductOption; qty: number } => Boolean(entry.product)),
    [quantities, productById]
  );
  const subtotal = chosen.reduce((sum, entry) => sum + entry.product.price * entry.qty, 0);
  const selectedZone = zones.find((zone) => zone.id === zoneId) ?? null;
  const shipping = method === "courier" && selectedZone
    ? selectedZone.freeDeliveryThreshold !== null && subtotal >= selectedZone.freeDeliveryThreshold ? 0 : selectedZone.baseCost
    : 0;
  const cycleTotal = subtotal + shipping;
  const cadenceLabel = subscriptionCadenceLabel(cadence);
  const daySummary = cadence === "monthly"
    ? `روز ${faNumber(dayOfMonth)} ماه`
    : (weekdays[weekday] ?? "—");

  function maxFor(product: SubscriptionProductOption): number {
    const stockCap = product.remaining >= 0 ? product.remaining : 99;
    return Math.max(0, Math.min(product.maxQty, stockCap));
  }

  function changeQuantity(product: SubscriptionProductOption, direction: 1 | -1) {
    if (!product.available) return;
    setError("");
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

  async function submit() {
    if (busy) return;
    if (!chosen.length) {
      setError("حداقل یک نان برای اشتراک انتخاب کنید.");
      return;
    }
    if (cadence === "monthly" && (dayOfMonth < 1 || dayOfMonth > 31)) {
      setError("روز ماه اشتراک را انتخاب کنید.");
      return;
    }
    if (!slot) {
      setError("بازهٔ تحویل را انتخاب کنید.");
      return;
    }
    if (method === "courier" && !zoneId) {
      setError("برای ارسال با پیک، محدودهٔ ارسال را انتخاب کنید.");
      return;
    }
    if (method === "courier" && address.trim().length < 10) {
      setError("نشانی کامل تحویل را وارد کنید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cadence,
          ...(cadence === "weekly" ? { weekday } : { dayOfMonth }),
          slot,
          method,
          zoneId: method === "courier" ? zoneId : "",
          address: method === "courier" ? address : "",
          items: chosen.map((entry) => ({ productId: entry.product.id, qty: entry.qty }))
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.message ?? "ذخیرهٔ اشتراک انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="space-y-5">
        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="subscription-day-title">
          <div className="mb-4">
            <p className="text-xs font-bold text-tart-red-dark">برنامهٔ {cadenceLabel}</p>
            <h2 id="subscription-day-title" className="mt-1 text-lg font-extrabold">روز و بازهٔ تحویل</h2>
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-bold">دورهٔ اشتراک</legend>
            <div className="grid grid-cols-2 gap-2">
              {SUBSCRIPTION_CADENCES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={cadence === value}
                  onClick={() => {
                    setCadence(value);
                    setError("");
                  }}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-bold transition ${cadence === value ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                >
                  {SUBSCRIPTION_CADENCE_CHOICE_LABELS[value]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-6 text-tart-muted">
              {cadence === "monthly"
                ? "هر ماه در همین روز تحویل می‌شود؛ اگر ماهی این روز را نداشته باشد، آن ماه سفارشی ندارد."
                : "هر هفته در همین روز هفته تحویل می‌شود."}
            </p>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="mb-2 text-xs font-bold">{cadence === "monthly" ? "روز ماه" : "روز هفته"}</legend>
            {cadence === "monthly" ? (
              <>
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={dayOfMonth === day}
                      onClick={() => setDayOfMonth(day)}
                      className={`rounded-xl border py-2 text-xs font-bold transition ${dayOfMonth === day ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                    >
                      {faNumber(day)}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                  روزهای ۲۹ تا ۳۱ در ماه‌های کوتاه‌تر ممکن است در آن ماه نباشند؛ آن ماه سفارشی ساخته نمی‌شود.
                </p>
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                {weekdays.map((label, index) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={weekday === index}
                    onClick={() => setWeekday(index)}
                    className={`rounded-full border px-4 py-2 text-xs font-bold transition ${weekday === index ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="mt-5">
            <legend className="mb-2 text-xs font-bold">بازهٔ تحویل</legend>
            <div className="flex flex-wrap gap-2">
              {slots.map((value) => {
                const short = value.split(" (")[0];
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={slot === value}
                    title={value}
                    onClick={() => setSlot(value)}
                    className={`rounded-full border px-5 py-2 text-xs font-bold transition ${slot === value ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                  >
                    {short}
                  </button>
                );
              })}
            </div>
            {slot && <p className="mt-2 text-[11px] text-tart-muted">{slot}</p>}
          </fieldset>

          <fieldset className="mt-5">
            <legend className="mb-2 text-xs font-bold">روش تحویل</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["pickup", "courier"] as const).map((value) => {
                const disabled = value === "courier" && !zones.length;
                return (
                  <label
                    key={value}
                    className={`cursor-pointer rounded-xl border p-3 text-xs transition ${method === value ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10 bg-tart-cream"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                  >
                    <input
                      type="radio"
                      name="subscription-method"
                      className="sr-only"
                      checked={method === value}
                      disabled={disabled}
                      onChange={() => setMethod(value)}
                    />
                    <strong className="block text-sm">{methodLabels[value]}</strong>
                    <small className="mt-1 block text-tart-muted">
                      {value === "pickup"
                        ? "کاشمر، بلوار سید مرتضی، انتهای میلان — هر روز ۶ تا ۲۲"
                        : zones.length ? "محدوده و نشانی کامل تحویل را وارد کنید" : "محدودهٔ ارسال هنوز پیکربندی نشده است"}
                    </small>
                  </label>
                );
              })}
            </div>
            {method === "courier" && zones.length > 0 && (
              <div className="mt-3 grid gap-3">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold">محدودهٔ ارسال</span>
                  <select
                    value={zoneId}
                    onChange={(event) => setZoneId(event.target.value)}
                    className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
                  >
                    <option value="">انتخاب محدوده…</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name} — هزینهٔ پیک: {formatToman(zone.baseCost, false)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold">نشانی کامل تحویل</span>
                  <textarea
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    rows={2}
                    maxLength={2000}
                    placeholder="خیابان، کوچه، پلاک و واحد"
                    className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
                  />
                </label>
              </div>
            )}
          </fieldset>
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="subscription-basket-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-tart-red-dark">سبد {cadenceLabel}</p>
              <h2 id="subscription-basket-title" className="mt-1 text-lg font-extrabold">نان‌های اشتراک</h2>
            </div>
            <span className="rounded-full bg-tart-cream px-3 py-1 text-[11px] font-bold text-tart-muted">
              {faNumber(chosen.length)} نان انتخاب شده
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => {
              const qty = quantities[product.id] ?? 0;
              const max = maxFor(product);
              return (
                <article key={product.id} className={`flex flex-col gap-3 rounded-xl border p-3 transition ${qty > 0 ? "border-tart-red/40 bg-tart-red/5" : "border-tart-charcoal/6 bg-white"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold">{product.name}</h3>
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
                        disabled={qty === 0}
                        onClick={() => changeQuantity(product, -1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center font-nums text-sm font-extrabold">{qty > 0 ? faNumber(qty) : "۰"}</span>
                      <button
                        type="button"
                        aria-label={`افزایش تعداد ${product.name}`}
                        disabled={!product.available || qty >= max}
                        onClick={() => changeQuantity(product, 1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {!product.available && <p className="text-[11px] text-tart-muted">{product.stockLabel}؛ فعلاً قابل انتخاب نیست.</p>}
                </article>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-24" aria-labelledby="subscription-summary-title">
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 id="subscription-summary-title" className="text-base font-extrabold">خلاصهٔ اشتراک</h2>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-tart-muted">دوره</dt>
              <dd className="font-bold">{cadenceLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tart-muted">{cadence === "monthly" ? "روز ماه" : "روز هفته"}</dt>
              <dd className="font-bold">{daySummary}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tart-muted">بازه</dt>
              <dd className="font-bold">{slot || "انتخاب نشده"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tart-muted">روش تحویل</dt>
              <dd className="text-left font-bold">{methodLabels[method]}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2">
              <dt className="text-tart-muted">جمع نان‌ها</dt>
              <dd className="font-nums">{formatToman(subtotal, false)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-tart-muted">ارسال</dt>
              <dd className="font-nums">{method === "courier" ? (selectedZone ? formatToman(shipping, false) : "—") : "بدون هزینه"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2 text-sm font-extrabold">
              <dt>جمع {cadenceLabel}</dt>
              <dd className="font-nums text-tart-red">{formatToman(cycleTotal, false)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] leading-6 text-tart-muted">
            مبلغ نهایی و موجودی هنگام تأیید پیش‌نویس روی سرور بررسی می‌شود؛ پرداخت پس از تأیید سفارش انجام می‌گیرد.
          </p>
          {error && <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">{error}</p>}
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="mt-4 w-full rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "در حال ذخیره…" : "فعال‌کردن اشتراک"}
          </button>
        </div>
      </aside>
    </div>
  );
}
