"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { faNumber, formatToman } from "@/lib/money";
import type { B2BCatalogBakery, B2BCatalogProduct } from "@/lib/b2b";
import { b2bOrderFlow, b2bOrderStatusLabel } from "@/lib/b2b-shared";
import { wholesaleTierForQuantity, wholesaleTierRangeLabel, wholesaleTiersFor, wholesaleWindowTimeLabel, wholesaleWindowZoneNames, type WholesaleDeliveryWindow, type WholesaleDeliveryZone } from "@/lib/wholesale-pricing";

type SuccessOrder = {
  trackingCode: string;
  status: string;
  deliveryMethod: string;
  deliveryDate: string;
  total: number;
};

const stockChipClass: Record<string, string> = {
  in: "bg-tart-green/10 text-tart-green",
  low: "bg-tart-gold/15 text-tart-brown",
  out: "bg-tart-red/8 text-tart-red-dark"
};

export default function B2BBasket({
  bakeries,
  buyerAddress,
  deliveryZones,
  deliveryWindows
}: {
  bakeries: B2BCatalogBakery[];
  buyerAddress: string;
  deliveryZones: WholesaleDeliveryZone[];
  deliveryWindows: WholesaleDeliveryWindow[];
}) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "courier">("pickup");
  const [windowId, setWindowId] = useState(deliveryWindows[0]?.id ?? "");
  const [zoneId, setZoneId] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [success, setSuccess] = useState<SuccessOrder | null>(null);

  const selectedWindow = deliveryWindows.find((window) => window.id === windowId) ?? null;
  const windowZones = selectedWindow
    ? deliveryZones.filter((zone) => selectedWindow.zoneIds.includes(zone.id))
    : [];

  function chooseWindow(nextId: string) {
    setWindowId(nextId);
    const nextWindow = deliveryWindows.find((window) => window.id === nextId);
    if (!nextWindow || !nextWindow.zoneIds.includes(zoneId)) {
      setZoneId(nextWindow?.zoneIds[0] ?? "");
    }
  }

  const productByKey = useMemo(() => {
    const map = new Map<string, B2BCatalogProduct>();
    for (const bakery of bakeries) {
      for (const product of bakery.products) map.set(product.key, product);
    }
    return map;
  }, [bakeries]);

  const selected = useMemo(
    () =>
      Object.entries(quantities)
        .map(([key, quantity]) => {
          const product = productByKey.get(key);
          if (!product || quantity <= 0) return null;
          const unitPrice = wholesaleTierForQuantity(product, quantity).price;
          return { product, quantity, unitPrice, lineTotal: unitPrice * quantity };
        })
        .filter(
          (item): item is { product: B2BCatalogProduct; quantity: number; unitPrice: number; lineTotal: number } =>
            Boolean(item)
        ),
    [quantities, productByKey]
  );

  const total = selected.reduce((sum, item) => sum + item.lineTotal, 0);

  const bakeryShortfalls = useMemo(
    () =>
      bakeries
        .map((bakery) => {
          const quantity = bakery.products.reduce((sum, product) => sum + (quantities[product.key] ?? 0), 0);
          return { name: bakery.name, quantity, shortfall: Math.max(0, bakery.minOrder - quantity) };
        })
        .filter((entry) => entry.quantity > 0 && entry.shortfall > 0),
    [bakeries, quantities]
  );

  function changeQuantity(product: B2BCatalogProduct, delta: 1 | -1) {
    setStatus(null);
    setQuantities((current) => {
      const value = current[product.key] ?? 0;
      let next: number;
      if (delta > 0) {
        if (product.available < 1) return current;
        next = value === 0 ? 1 : Math.min(product.available, value + 1);
      } else {
        next = value <= 1 ? 0 : value - 1;
      }
      const copy = { ...current };
      if (next > 0) copy[product.key] = next;
      else delete copy[product.key];
      return copy;
    });
  }

  async function submit() {
    if (busy) return;
    setStatus(null);
    if (!selected.length) {
      setStatus({ type: "err", text: "دست‌کم یک محصول انتخاب کنید." });
      return;
    }
    if (bakeryShortfalls.length) {
      const first = bakeryShortfalls[0];
      setStatus({
        type: "err",
        text: `حداقل سفارش عمدهٔ «${first.name}» رعایت نشده؛ ${faNumber(first.shortfall)} عدد دیگر انتخاب کنید.`
      });
      return;
    }
    for (const item of selected) {
      if (item.quantity > item.product.available) {
        setStatus({
          type: "err",
          text: `فقط ${faNumber(item.product.available)} عدد از «${item.product.name}» برای سفارش عمده باقی مانده است.`
        });
        return;
      }
    }
    if (deliveryMethod === "courier" && buyerAddress.trim().length < 10) {
      setStatus({ type: "err", text: "نشانی کسب‌وکار برای ارسال با پیک کامل نیست؛ نشانی ثبت‌شده را کامل کنید." });
      return;
    }
    if (!selectedWindow) {
      setStatus({ type: "err", text: "بازهٔ ارسال عمده را انتخاب کنید." });
      return;
    }
    if (deliveryMethod === "courier" && !zoneId) {
      setStatus({ type: "err", text: "محدودهٔ ارسال داخل کاشمر را انتخاب کنید." });
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/account/b2b/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryMethod,
          windowId: selectedWindow.id,
          zoneId,
          items: selected.map((item) => ({
            bakery: item.product.bakerySlug,
            product: item.product.name,
            quantity: item.quantity
          }))
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "ثبت سفارش عمده انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      const order = result.order ?? {};
      setSuccess({
        trackingCode: String(order.trackingCode ?? ""),
        status: String(order.status ?? "new"),
        deliveryMethod: String(order.deliveryMethod ?? deliveryMethod),
        deliveryDate: String(order.deliveryDate ?? ""),
        total: Number(order.total ?? total)
      });
      setQuantities({});
      setStatus({ type: "ok", text: result.message ?? "سفارش عمده ثبت شد؛ کد پیگیری را نگه دارید." });
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  const flow = success ? b2bOrderFlow(success.deliveryMethod) : [];
  const flowIndex = success ? flow.indexOf(success.status as (typeof flow)[number]) : -1;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="space-y-4">
        {status && (
          <p
            role={status.type === "err" ? "alert" : "status"}
            aria-live="polite"
            className={`rounded-2xl px-4 py-3 text-sm leading-7 ${
              status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"
            }`}
          >
            {status.text}
          </p>
        )}

        {success && (
          <section
            aria-label="سفارش عمدهٔ ثبت‌شده"
            className="rounded-2xl border border-tart-green/25 bg-tart-green/8 p-5 text-sm leading-7 text-tart-green"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">سفارش عمده ثبت شد.</p>
                <p className="mt-1 font-nums text-xs">
                  کد پیگیری:{" "}
                  <strong dir="ltr" className="font-latin font-nums text-base">
                    {success.trackingCode}
                  </strong>
                </p>
              </div>
              <span className="rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold">
                {b2bOrderStatusLabel(success.status)}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px]">
              {flow.map((step, index) => (
                <span
                  key={step}
                  className={`rounded-full px-2.5 py-1 font-bold ${
                    index <= flowIndex
                      ? "bg-tart-green text-white"
                      : "bg-white/70 text-tart-green/70"
                  }`}
                >
                  {b2bOrderStatusLabel(step)}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-tart-green/80">
              وضعیت سفارش از همین بخش و پنل مدیریت قابل پیگیری است؛ برای تغییر زمان یا اقلام با نانوایی تماس بگیرید.
            </p>
            {success.trackingCode && (
              <Link
                href={`/b2b/orders/${encodeURIComponent(success.trackingCode)}`}
                className="mt-3 inline-flex rounded-full bg-tart-green px-4 py-2 text-[11px] font-bold text-white"
              >
                جزئیات سفارش عمده
              </Link>
            )}
          </section>
        )}

        {bakeries.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-6 text-center text-sm text-tart-muted">
            محصولی برای خرید عمده در نانوایی‌های کاشمر ثبت نشده است؛ کمی بعد دوباره سر بزنید.
          </p>
        ) : (
          bakeries.map((bakery) => (
            <section key={bakery.slug} aria-label={`نانوایی ${bakery.name}`} className="rounded-3xl border border-tart-charcoal/6 bg-white/60 p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold">{bakery.name}</h3>
                  <p className="mt-0.5 text-[11px] text-tart-muted">{bakery.neighborhood}</p>
                </div>
                <span className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                  حداقل سفارش عمدهٔ این نانوایی: {faNumber(bakery.minOrder)} عدد
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {bakery.products.map((product) => {
                  const quantity = quantities[product.key] ?? 0;
                  const unitPrice = quantity > 0 ? wholesaleTierForQuantity(product, quantity).price : product.wholesalePrice;
                  const canAdd = product.available >= 1;
                  return (
                    <article
                      key={product.key}
                      className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-sm font-extrabold">{product.name}</h4>
                          <p className="mt-1 font-nums text-sm font-extrabold text-tart-red-dark">
                            قیمت عمده: {formatToman(unitPrice)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            stockChipClass[product.stockState] ?? "bg-tart-charcoal/6 text-tart-muted"
                          }`}
                        >
                          {product.stockLabel}
                        </span>
                      </div>
                      <p className="mt-2 font-nums text-[11px] text-tart-muted">
                        {product.available > 0 ? `موجودی امروز: ${faNumber(product.available)} عدد` : "موجودی امروز تمام شده است"}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] text-tart-muted">
                          حداقل تعداد عمده: {faNumber(bakery.minOrder)} عدد
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => changeQuantity(product, -1)}
                            disabled={quantity === 0}
                            aria-label={`کم کردن تعداد ${product.name}`}
                            className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 text-base font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-40"
                          >
                            −
                          </button>
                          <span dir="ltr" className="min-w-9 text-center font-nums text-sm font-extrabold">
                            {faNumber(quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQuantity(product, 1)}
                            disabled={!canAdd || quantity >= product.available}
                            aria-label={`افزودن تعداد ${product.name}`}
                            className="grid h-8 w-8 place-items-center rounded-full bg-tart-red text-base font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      {quantity > 0 && (
                        <p className="mt-2 font-nums text-[11px] font-bold text-tart-charcoal">
                          جمع این قلم: {formatToman(unitPrice * quantity)}
                        </p>
                      )}
                      <div className="mt-2 border-t border-tart-charcoal/8 pt-2">
                        <p className="text-[10px] font-bold text-tart-muted">پلکان قیمت عمده</p>
                        <ul className="mt-1.5 space-y-1">
                          {wholesaleTiersFor(product).map((tier, index, tiers) => {
                            const activeTier = quantity > 0 && wholesaleTierForQuantity(product, quantity).minQty === tier.minQty;
                            return (
                              <li
                                key={tier.minQty}
                                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[10px] ${
                                  activeTier ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-cream/70 text-tart-charcoal"
                                }`}
                              >
                                <span>{wholesaleTierRangeLabel(tiers, index)}</span>
                                <strong className="font-nums">{formatToman(tier.price)}</strong>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <aside className="lg:sticky lg:top-24">
        <div className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_8px_32px_rgba(26,26,26,.08)]">
          <h2 className="text-lg font-extrabold">خلاصهٔ سفارش عمده</h2>
          {selected.length > 0 ? (
            <ul className="mt-3 space-y-2 text-xs">
              {selected.map((item) => (
                <li key={item.product.key} className="flex items-start justify-between gap-2 border-b border-tart-charcoal/5 pb-2 last:border-0 last:pb-0">
                  <span className="min-w-0">
                    <strong className="block font-bold">{item.product.name}</strong>
                    <span className="text-[10px] text-tart-muted">
                      {item.product.bakeryName} · {faNumber(item.quantity)} عدد
                    </span>
                  </span>
                  <span className="shrink-0 font-nums font-bold">
                    {formatToman(item.lineTotal, false)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl border border-dashed border-tart-charcoal/12 bg-tart-cream/50 p-4 text-xs leading-6 text-tart-muted">
              هنوز محصولی انتخاب نکرده‌اید؛ از هر نانوایی، محصول را با حداقل تعداد عمده به سبد اضافه کنید.
            </p>
          )}

          <div className="mt-4 border-t border-tart-charcoal/8 pt-4">
            <span className="mb-2 block text-xs font-bold text-[#4a423a]">روش تحویل</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMethod("pickup")}
                aria-pressed={deliveryMethod === "pickup"}
                className={`rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                  deliveryMethod === "pickup"
                    ? "bg-tart-red text-white shadow-[0_8px_24px_rgba(217,38,38,.25)]"
                    : "border border-tart-charcoal/10 bg-tart-cream text-tart-charcoal"
                }`}
              >
                دریافت حضوری
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMethod("courier")}
                aria-pressed={deliveryMethod === "courier"}
                className={`rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                  deliveryMethod === "courier"
                    ? "bg-tart-red text-white shadow-[0_8px_24px_rgba(217,38,38,.25)]"
                    : "border border-tart-charcoal/10 bg-tart-cream text-tart-charcoal"
                }`}
              >
                ارسال با پیک
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-6 text-tart-muted">
              {deliveryMethod === "pickup"
                ? "دریافت حضوری از نانوایی‌های انتخاب‌شده در کاشمر."
                : `ارسال با پیک در کاشمر به نشانی: ${buyerAddress || "نشانی ثبت نشده"}`}
            </p>
          </div>

          <div className="mt-4 border-t border-tart-charcoal/8 pt-4">
            <span className="mb-2 block text-xs font-bold text-[#4a423a]">بازهٔ ارسال عمده</span>
            {deliveryWindows.length ? (
              <div className="space-y-2">
                {deliveryWindows.map((window) => {
                  const active = windowId === window.id;
                  const zoneNames = wholesaleWindowZoneNames(window, deliveryZones);
                  return (
                    <label
                      key={window.id}
                      className={`block cursor-pointer rounded-xl border p-3 text-[11px] transition ${
                        active ? "border-tart-red bg-tart-red/6" : "border-tart-charcoal/10 bg-tart-cream/40"
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold">
                          <input
                            type="radio"
                            name="b2b-window"
                            checked={active}
                            onChange={() => chooseWindow(window.id)}
                            className="h-3.5 w-3.5"
                          />
                          {window.label}
                        </span>
                        <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">
                          ظرفیت: {faNumber(window.capacity)} عدد
                        </span>
                      </span>
                      <span className="mt-1 block font-nums text-tart-charcoal">
                        {wholesaleWindowTimeLabel(window)}
                      </span>
                      <span className="mt-0.5 block leading-5 text-tart-muted">
                        محدوده‌ها: {zoneNames.length ? zoneNames.join("، ") : "—"}
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-tart-charcoal/12 bg-tart-cream/50 p-3 text-[11px] leading-6 text-tart-muted">
                هنوز بازهٔ ارسال عمده‌ای تعریف نشده است.
              </p>
            )}
            <label className="mt-3 block">
              <span className="mb-1.5 block text-[11px] font-bold text-[#4a423a]">
                محدودهٔ ارسال داخل کاشمر{deliveryMethod === "pickup" ? " (اختیاری)" : ""}
              </span>
              <select
                value={zoneId}
                onChange={(event) => setZoneId(event.target.value)}
                disabled={!selectedWindow}
                className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs disabled:opacity-50"
              >
                <option value="">انتخاب محدوده</option>
                {windowZones.map((zone) => (
                  <option key={zone.id} value={zone.id}>{zone.name}</option>
                ))}
              </select>
            </label>
            <p className="mt-1.5 text-[10px] leading-5 text-tart-muted">
              ظرفیت هر بازه برای امروز است و هنگام تأیید سفارش عمده روی سرور رزرو می‌شود.
            </p>
          </div>

          {bakeryShortfalls.length > 0 && (
            <ul className="mt-3 space-y-2">
              {bakeryShortfalls.map((entry) => (
                <li key={entry.name} className="rounded-xl bg-tart-gold/15 px-3 py-2 text-[11px] leading-6 text-tart-brown">
                  برای «{entry.name}» {faNumber(entry.shortfall)} عدد دیگر تا حداقل سفارش عمده مانده است.
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-tart-charcoal/8 pt-4">
            <span className="text-xs font-bold text-tart-muted">جمع کل</span>
            <strong className="font-nums text-lg font-extrabold text-tart-red-dark">
              {formatToman(total)}
            </strong>
          </div>

          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || selected.length === 0 || bakeryShortfalls.length > 0}
            className="mt-4 w-full rounded-full bg-tart-red px-5 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
          >
            {busy ? "در حال ثبت سفارش…" : "ثبت سفارش عمده"}
          </button>
        </div>
      </aside>
    </div>
  );
}
