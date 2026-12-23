"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatToman, faNumber } from "@/lib/money";
import { subscriptionCadenceLabel, type SubscriptionCadence } from "@/lib/subscription-cadence";

export interface DraftReviewItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  minQty: number;
  maxQty: number;
  isActive: boolean;
}

export interface DraftReviewZone {
  id: string;
  name: string;
  baseCost: number;
  freeDeliveryThreshold: number | null;
  cashOnDeliveryEnabled: boolean;
}

const methodLabels: Record<string, string> = { pickup: "تحویل حضوری از مجتمع", courier: "ارسال با پیک در کاشمر" };
const paymentOptions: { id: "card_to_card" | "cash_on_delivery"; title: string; sub: string }[] = [
  { id: "card_to_card", title: "کارت‌به‌کارت", sub: "پس از تأیید سفارش، رسید انتقال را بارگذاری کنید تا مدیر آن را بررسی کند." },
  { id: "cash_on_delivery", title: "پرداخت در محل", sub: "هزینهٔ سفارش را هنگام تحویل با پیک بپردازید." }
];

/** بازبینی، تغییر و تأیید پیش‌نویس سفارش اشتراک نان پیش از پرداخت. */
export default function SubscriptionDraftReview({
  draftId,
  deliveryDateLabel,
  deliveryDate,
  cadence,
  method,
  address,
  defaultSlot,
  slots,
  items,
  zone
}: {
  draftId: string;
  deliveryDateLabel: string;
  deliveryDate: string;
  cadence: SubscriptionCadence;
  method: string;
  address: string | null;
  defaultSlot: string;
  slots: readonly string[];
  items: DraftReviewItem[];
  zone: DraftReviewZone | null;
}) {
  const router = useRouter();
  const cadenceLabel = subscriptionCadenceLabel(cadence);
  const period = cadence === "monthly" ? "ماه" : "هفته";
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((item) => [item.productId, item.qty]))
  );
  const [slot, setSlot] = useState(defaultSlot);
  const [discountInput, setDiscountInput] = useState("");
  const [discount, setDiscount] = useState<{ ok: boolean; message: string; discount: number } | null>(null);
  const [discountBusy, setDiscountBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"card_to_card" | "cash_on_delivery">("card_to_card");
  const [slotStatus, setSlotStatus] = useState<"loading" | "ready" | "error">("loading");
  const [availableSlots, setAvailableSlots] = useState<{ slot: string; remaining: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setSlotStatus("loading");
    fetch(`/api/delivery-slots?date=${encodeURIComponent(deliveryDate)}&method=${encodeURIComponent(method)}`, {
      cache: "no-store",
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "بررسی ظرفیت بازه‌ها انجام نشد.");
        setAvailableSlots(result.slots ?? []);
        setSlotStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setSlotStatus("error");
      });
    return () => controller.abort();
  }, [deliveryDate, method]);

  const chosen = useMemo(
    () => items.flatMap((item) => {
      const qty = quantities[item.productId] ?? 0;
      return qty > 0 ? [{ ...item, qty }] : [];
    }),
    [items, quantities]
  );
  const subtotal = chosen.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountAmount = discount?.ok ? discount.discount : 0;
  const codAllowed = method === "courier" && Boolean(zone?.cashOnDeliveryEnabled);
  const shipping = method === "courier" && zone
    ? zone.freeDeliveryThreshold !== null && subtotal >= zone.freeDeliveryThreshold ? 0 : zone.baseCost
    : 0;
  const total = Math.max(0, subtotal - discountAmount + shipping);
  const hasUnpricedItem = chosen.some((item) => item.price <= 0);
  const slotAvailable = (value: string) =>
    slotStatus !== "ready" || availableSlots.some((entry) => entry.slot === value);

  function changeQuantity(item: DraftReviewItem, direction: 1 | -1) {
    setError("");
    setDiscount(null);
    setQuantities((current) => {
      const currentQty = current[item.productId] ?? 0;
      const max = Math.max(0, Math.min(item.maxQty, 99));
      if (direction === 1) {
        if (currentQty >= max) return current;
        return { ...current, [item.productId]: Math.min(currentQty + 1, max) };
      }
      if (currentQty <= 0) return current;
      const next = currentQty - 1;
      const copy = { ...current };
      if (next === 0) delete copy[item.productId];
      else copy[item.productId] = next;
      return copy;
    });
  }

  async function applyDiscount() {
    if (!discountInput.trim() || discountBusy) return;
    if (!chosen.length) {
      setDiscount({ ok: false, message: "حداقل یک نان در سفارش بماند.", discount: 0 });
      return;
    }
    setDiscountBusy(true);
    try {
      const response = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: discountInput,
          itemCounts: chosen.map((item) => ({ productId: item.productId, qty: item.qty })),
          deliveryMethod: method,
          zoneId: method === "courier" ? zone?.id ?? "" : ""
        })
      });
      const result = await response.json();
      setDiscount({ ok: Boolean(result.ok), message: result.message ?? "بررسی کد تخفیف انجام نشد.", discount: Number(result.discount ?? 0) });
    } catch {
      setDiscount({ ok: false, message: "بررسی کد تخفیف انجام نشد؛ دوباره تلاش کنید.", discount: 0 });
    } finally {
      setDiscountBusy(false);
    }
  }

  async function confirm() {
    if (busy) return;
    if (!chosen.length) {
      setError("حداقل یک نان برای تأیید سفارش لازم است.");
      return;
    }
    if (!slot) {
      setError("بازهٔ تحویل را انتخاب کنید.");
      return;
    }
    if (!slotAvailable(slot)) {
      setError("ظرفیت این بازه تکمیل است؛ بازهٔ دیگری انتخاب کنید.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/account/subscriptions/drafts/${encodeURIComponent(draftId)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: chosen.map((item) => ({ productId: item.productId, qty: item.qty })),
          slot,
          discountCode: discount?.ok ? discountInput : "",
          paymentMethod
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.orderNumber) {
        setError(result.message ?? "تأیید سفارش انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      router.push(`/orders/${encodeURIComponent(result.orderNumber)}?new=1`);
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="space-y-5">
        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="draft-delivery-title">
          <h2 id="draft-delivery-title" className="text-base font-extrabold">روز و روش تحویل</h2>
          <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">دوره</dt>
              <dd className="mt-1 font-bold">{cadenceLabel}</dd>
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روز تحویل</dt>
              <dd className="mt-1 font-bold">{deliveryDateLabel}</dd>
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روش تحویل</dt>
              <dd className="mt-1 font-bold">{methodLabels[method] ?? method}</dd>
              {method === "courier" && address && <dd className="mt-1 text-[11px] leading-6 text-tart-muted">{address}</dd>}
            </div>
          </dl>

          <fieldset className="mt-4">
            <legend className="mb-2 text-xs font-bold">بازهٔ تحویل</legend>
            <div className="flex flex-wrap gap-2">
              {slots.map((value) => {
                const enabled = slotAvailable(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={slot === value}
                    title={value}
                    disabled={!enabled}
                    onClick={() => setSlot(value)}
                    className={`rounded-full border px-5 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${slot === value ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream hover:border-tart-red/40"}`}
                  >
                    {value.split(" (")[0]}
                  </button>
                );
              })}
            </div>
            <p role="status" className="mt-2 text-[11px] leading-6 text-tart-muted">
              {slotStatus === "loading"
                ? "در حال بررسی ظرفیت بازه‌ها…"
                : slotStatus === "error"
                  ? "بررسی ظرفیت بازه‌ها انجام نشد؛ ظرفیت هنگام تأیید روی سرور بررسی می‌شود."
                  : availableSlots.length
                    ? `بازه‌های دارای ظرفیت: ${availableSlots.map((entry) => entry.slot.split(" (")[0]).join("، ")}`
                    : "برای این روز و روش تحویل، بازهٔ خالی نمانده است."}
            </p>
          </fieldset>
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="draft-items-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-tart-red-dark">سبد این {period}</p>
              <h2 id="draft-items-title" className="mt-1 text-base font-extrabold">نان‌ها و تعداد</h2>
              <p className="mt-1 text-xs leading-6 text-tart-muted">پیش از تأیید می‌توانید تعداد هر نان را کم یا زیاد کنید؛ برای حذف، تعداد را به صفر برسانید.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => {
              const qty = quantities[item.productId] ?? 0;
              return (
                <article key={item.productId} className={`flex flex-col gap-3 rounded-xl border p-3 transition ${qty > 0 ? "border-tart-red/40 bg-tart-red/5" : "border-tart-charcoal/6 bg-white"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold">{item.name}</h3>
                    <span className="shrink-0 rounded-full bg-tart-cream px-2.5 py-1 text-[10px] font-bold text-tart-muted">
                      {qty > 0 ? `${faNumber(qty)} عدد` : "حذف"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-nums text-xs text-tart-red-dark">{item.price > 0 ? formatToman(item.price, false) : "قیمت روز تماس"}</strong>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`کاهش تعداد ${item.name}`}
                        disabled={qty === 0}
                        onClick={() => changeQuantity(item, -1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center font-nums text-sm font-extrabold">{qty > 0 ? faNumber(qty) : "۰"}</span>
                      <button
                        type="button"
                        aria-label={`افزایش تعداد ${item.name}`}
                        disabled={qty >= Math.min(item.maxQty, 99)}
                        onClick={() => changeQuantity(item, 1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="draft-discount-title">
          <h2 id="draft-discount-title" className="text-base font-extrabold">کد تخفیف</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={discountInput}
              onChange={(event) => setDiscountInput(event.target.value.toUpperCase())}
              maxLength={50}
              placeholder="مثلاً WELCOME10"
              className="min-w-48 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => void applyDiscount()}
              disabled={discountBusy || !discountInput.trim()}
              className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {discountBusy ? "در حال بررسی…" : "اعمال کد"}
            </button>
          </div>
          {discount && (
            <p role={discount.ok ? "status" : "alert"} className={`mt-3 rounded-xl px-3 py-2 text-xs leading-6 ${discount.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
              {discount.message}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="draft-payment-title">
          <h2 id="draft-payment-title" className="text-base font-extrabold">روش پرداخت</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {paymentOptions
              .filter((option) => option.id === "card_to_card" || codAllowed)
              .map((option) => (
                <label key={option.id} className={`cursor-pointer rounded-xl border p-4 text-xs transition ${paymentMethod === option.id ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10 bg-tart-cream"}`}>
                  <input
                    type="radio"
                    name="draft-payment"
                    className="sr-only"
                    checked={paymentMethod === option.id}
                    onChange={() => setPaymentMethod(option.id)}
                  />
                  <strong className="block text-sm">{option.title}</strong>
                  <small className="mt-1 block leading-6 text-tart-muted">{option.sub}</small>
                </label>
              ))}
          </div>
          {method === "pickup" && <p className="mt-2 text-[11px] text-tart-muted">پرداخت در محل برای تحویل حضوری فعال نیست.</p>}
        </section>
      </div>

      <aside className="lg:sticky lg:top-24" aria-labelledby="draft-summary-title">
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 id="draft-summary-title" className="text-base font-extrabold">خلاصهٔ سفارش</h2>
          <dl className="mt-4 space-y-2 text-xs">
            {chosen.map((item) => (
              <div key={item.productId} className="flex justify-between gap-3">
                <dt className="text-tart-muted">{item.name} × {faNumber(item.qty)}</dt>
                <dd className="font-nums">{item.price > 0 ? formatToman(item.price * item.qty, false) : "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2">
              <dt className="text-tart-muted">جمع اقلام</dt>
              <dd className="font-nums">{formatToman(subtotal, false)}</dd>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between gap-3 text-tart-green">
                <dt>تخفیف</dt>
                <dd className="font-nums">− {formatToman(discountAmount, false)}</dd>
              </div>
            )}
            {method === "courier" && (
              <div className="flex justify-between gap-3">
                <dt className="text-tart-muted">ارسال{zone ? ` (${zone.name})` : ""}</dt>
                <dd className="font-nums">{zone ? formatToman(shipping, false) : "—"}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2 text-sm font-extrabold">
              <dt>مبلغ نهایی</dt>
              <dd className="font-nums text-tart-red">{hasUnpricedItem ? "پس از محاسبهٔ قیمت" : formatToman(total)}</dd>
            </div>
          </dl>
          {hasUnpricedItem && <p className="mt-2 text-[11px] leading-6 text-tart-brown">قیمت یکی از نان‌ها هنوز ثبت نشده است؛ در صورت خطا آن را از سبد حذف کنید.</p>}
          {error && <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">{error}</p>}
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={busy}
            className="mt-4 w-full rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "در حال ثبت سفارش…" : "تأیید سفارش و پرداخت"}
          </button>
          <p className="mt-3 text-[11px] leading-6 text-tart-muted">
            موجودی روز، ظرفیت بازه و کد تخفیف هنگام تأیید روی سرور بررسی می‌شوند.
          </p>
        </div>
      </aside>
    </div>
  );
}
