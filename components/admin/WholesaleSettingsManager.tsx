"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { faNumber, formatToman } from "@/lib/money";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import {
  wholesaleTierRangeLabel,
  wholesaleTiersFor,
  type WholesaleDeliveryWindow,
  type WholesaleDeliveryZone,
  type WholesalePriceTier
} from "@/lib/wholesale-pricing";

type SettingsProduct = { name: string; wholesalePrice: number; wholesaleTiers?: WholesalePriceTier[] };
type SettingsBakery = { slug: string; name: string; wholesaleMinOrder?: number; products: SettingsProduct[] };
type InitialSettings = {
  bakeries: SettingsBakery[];
  deliveryZones: WholesaleDeliveryZone[];
  deliveryWindows: WholesaleDeliveryWindow[];
};

type TierDraft = { minQty: string; price: string };
type ProductDraft = { name: string; wholesalePrice: number; tiers: TierDraft[] };
type BakeryDraft = { slug: string; name: string; wholesaleMinOrder: string; products: ProductDraft[] };
type ZoneDraft = { id: string; name: string };
type WindowDraft = { id: string; label: string; start: string; end: string; capacity: string; zoneIds: string[] };

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-sm";
const labelClass = "mb-1 block text-xs font-bold text-[#4a423a]";
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function parsePositiveInt(raw: string): number | null {
  const normalized = raw.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isSafeInteger(value) && value >= 1 ? value : null;
}

function parseNonNegativeInt(raw: string): number | null {
  const normalized = raw.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function toDraft(settings: InitialSettings): {
  bakeries: BakeryDraft[];
  zones: ZoneDraft[];
  windows: WindowDraft[];
} {
  return {
    bakeries: settings.bakeries.map((bakery) => ({
      slug: bakery.slug,
      name: bakery.name,
      wholesaleMinOrder: String(bakery.wholesaleMinOrder ?? 1),
      products: bakery.products.map((product) => {
        const configured = product.wholesaleTiers?.length ? product.wholesaleTiers : wholesaleTiersFor(product);
        return {
          name: product.name,
          wholesalePrice: product.wholesalePrice,
          tiers: configured.map((tier) => ({ minQty: String(tier.minQty), price: String(tier.price) }))
        };
      })
    })),
    zones: settings.deliveryZones.map((zone) => ({ id: zone.id, name: zone.name })),
    windows: settings.deliveryWindows.map((window) => ({
      id: window.id,
      label: window.label,
      start: window.start,
      end: window.end,
      capacity: String(window.capacity),
      zoneIds: [...window.zoneIds]
    }))
  };
}

function tiersPreview(product: ProductDraft): string {
  const tiers: WholesalePriceTier[] = product.tiers
    .map((tier) => ({
      minQty: parsePositiveInt(tier.minQty) ?? 0,
      price: parsePositiveInt(tier.price) ?? 0
    }))
    .filter((tier) => tier.minQty > 0 && tier.price > 0)
    .sort((a, b) => a.minQty - b.minQty);
  if (!tiers.length) return "بدون پلکان؛ قیمت پایه اعمال می‌شود.";
  return tiers
    .map(
      (tier, index) =>
        `${wholesaleTierRangeLabel(tiers, index)}: ${formatToman(tier.price)}`
    )
    .join(" · ");
}

export default function WholesaleSettingsManager({
  initial,
  initialError = ""
}: {
  initial: InitialSettings | null;
  initialError?: string;
}) {
  const router = useRouter();
  const [bakeries, setBakeries] = useState<BakeryDraft[]>(() =>
    initial ? toDraft(initial).bakeries : []
  );
  const [zones, setZones] = useState<ZoneDraft[]>(() => (initial ? toDraft(initial).zones : []));
  const [windows, setWindows] = useState<WindowDraft[]>(() => (initial ? toDraft(initial).windows : []));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(
    initialError ? { type: "err", text: initialError } : null
  );

  function setBakeryMin(slug: string, value: string) {
    setBakeries((rows) => rows.map((row) => (row.slug === slug ? { ...row, wholesaleMinOrder: value } : row)));
  }

  function setTier(slug: string, productName: string, index: number, key: "minQty" | "price", value: string) {
    setBakeries((rows) =>
      rows.map((bakery) =>
        bakery.slug !== slug
          ? bakery
          : {
              ...bakery,
              products: bakery.products.map((product) =>
                product.name !== productName
                  ? product
                  : {
                      ...product,
                      tiers: product.tiers.map((tier, tierIndex) =>
                        tierIndex === index ? { ...tier, [key]: value } : tier
                      )
                    }
              )
            }
      )
    );
  }

  function addTier(slug: string, productName: string) {
    setBakeries((rows) =>
      rows.map((bakery) => {
        if (bakery.slug !== slug) return bakery;
        return {
          ...bakery,
          products: bakery.products.map((product) => {
            if (product.name !== productName) return product;
            const last = product.tiers[product.tiers.length - 1];
            const lastMin = parsePositiveInt(last?.minQty ?? "") ?? 1;
            return {
              ...product,
              tiers: [
                ...product.tiers,
                { minQty: String(lastMin + 10), price: last?.price ?? String(product.wholesalePrice) }
              ]
            };
          })
        };
      })
    );
  }

  function removeTier(slug: string, productName: string, index: number) {
    setBakeries((rows) =>
      rows.map((bakery) =>
        bakery.slug !== slug
          ? bakery
          : {
              ...bakery,
              products: bakery.products.map((product) =>
                product.name !== productName
                  ? product
                  : {
                      ...product,
                      tiers: product.tiers.length > 1 ? product.tiers.filter((_, tierIndex) => tierIndex !== index) : product.tiers
                    }
              )
            }
      )
    );
  }

  function addZone() {
    setZones((rows) => [...rows, { id: "", name: "" }]);
  }

  function removeZone(id: string) {
    if (windows.some((window) => window.zoneIds.includes(id))) {
      setStatus({ type: "err", text: "این محدوده در یکی از بازه‌های ارسال استفاده شده است؛ اول از بازه بردارید." });
      return;
    }
    setZones((rows) => rows.filter((zone) => zone.id !== id));
  }

  function addWindow() {
    setWindows((rows) => [
      ...rows,
      {
        id: "",
        label: "",
        start: "08:00",
        end: "10:00",
        capacity: "100",
        zoneIds: zones[0] ? [zones[0].id] : []
      }
    ]);
  }

  function toggleWindowZone(windowIndex: number, zoneId: string, checked: boolean) {
    setWindows((rows) =>
      rows.map((window, index) => {
        if (index !== windowIndex) return window;
        const next = checked
          ? [...new Set([...window.zoneIds, zoneId])]
          : window.zoneIds.filter((id) => id !== zoneId);
        return { ...window, zoneIds: next };
      })
    );
  }

  async function save() {
    if (busy) return;
    setStatus(null);

    const normalizedZones: ZoneDraft[] = [];
    const zoneIds = new Set<string>();
    for (const zone of zones) {
      const id = zone.id.trim().toLowerCase();
      const name = zone.name.trim();
      if (!/^[a-z0-9-]{2,64}$/.test(id)) {
        setStatus({ type: "err", text: "شناسهٔ محدوده باید حروف کوچک انگلیسی، عدد یا خط تیره باشد." });
        return;
      }
      if (name.length < 2) {
        setStatus({ type: "err", text: "نام محدوده را وارد کنید." });
        return;
      }
      if (zoneIds.has(id)) {
        setStatus({ type: "err", text: `شناسهٔ محدودهٔ «${id}» تکراری است.` });
        return;
      }
      zoneIds.add(id);
      normalizedZones.push({ id, name });
    }

    const normalizedWindows: WindowDraft[] = [];
    const windowIds = new Set<string>();
    for (const window of windows) {
      const id = window.id.trim().toLowerCase();
      const label = window.label.trim();
      if (!/^[a-z0-9-]{2,64}$/.test(id)) {
        setStatus({ type: "err", text: "شناسهٔ بازهٔ ارسال باید حروف کوچک انگلیسی، عدد یا خط تیره باشد." });
        return;
      }
      if (windowIds.has(id)) {
        setStatus({ type: "err", text: `شناسهٔ بازهٔ ارسال «${id}» تکراری است.` });
        return;
      }
      if (label.length < 2) {
        setStatus({ type: "err", text: "نام بازهٔ ارسال را وارد کنید." });
        return;
      }
      if (!timePattern.test(window.start) || !timePattern.test(window.end)) {
        setStatus({ type: "err", text: "ساعت شروع و پایان بازهٔ ارسال باید به شکل HH:MM باشد." });
        return;
      }
      if (window.start >= window.end) {
        setStatus({ type: "err", text: "ساعت پایان بازهٔ ارسال باید بعد از ساعت شروع باشد." });
        return;
      }
      const capacity = parseNonNegativeInt(window.capacity);
      if (capacity === null) {
        setStatus({ type: "err", text: "ظرفیت بازهٔ ارسال باید عدد صحیح صفر یا بیشتر باشد." });
        return;
      }
      if (!window.zoneIds.length) {
        setStatus({ type: "err", text: `دست‌کم یک محدوده برای بازهٔ «${label}» انتخاب کنید.` });
        return;
      }
      for (const zoneId of window.zoneIds) {
        if (!zoneIds.has(zoneId)) {
          setStatus({ type: "err", text: "محدودهٔ انتخاب‌شده برای بازهٔ ارسال تعریف نشده است." });
          return;
        }
      }
      windowIds.add(id);
      normalizedWindows.push({
        id,
        label,
        start: window.start,
        end: window.end,
        capacity: String(capacity),
        zoneIds: window.zoneIds
      });
    }

    const bakeryPayload: {
      slug: string;
      wholesaleMinOrder: number;
      products: { name: string; wholesaleTiers: WholesalePriceTier[] }[];
    }[] = [];
    for (const bakery of bakeries) {
      const minOrder = parsePositiveInt(bakery.wholesaleMinOrder);
      if (minOrder === null) {
        setStatus({ type: "err", text: `حداقل سفارش عمدهٔ «${bakery.name}» باید عدد صحیح دست‌کم ۱ باشد.` });
        return;
      }
      const products: { name: string; wholesaleTiers: WholesalePriceTier[] }[] = [];
      for (const product of bakery.products) {
        const tiers: WholesalePriceTier[] = [];
        const minQuantities = new Set<number>();
        for (const tier of product.tiers) {
          const minQty = parsePositiveInt(tier.minQty);
          const price = parsePositiveInt(tier.price);
          if (minQty === null || price === null) {
            setStatus({
              type: "err",
              text: `پلکان قیمت عمدهٔ «${product.name}» باید حداقل تعداد و قیمت عدد صحیح دست‌کم ۱ داشته باشد.`
            });
            return;
          }
          if (minQuantities.has(minQty)) {
            setStatus({
              type: "err",
              text: `حداقل تعداد پلکان قیمت عمدهٔ «${product.name}» تکراری است.`
            });
            return;
          }
          minQuantities.add(minQty);
          tiers.push({ minQty, price });
        }
        products.push({ name: product.name, wholesaleTiers: tiers.sort((a, b) => a.minQty - b.minQty) });
      }
      bakeryPayload.push({ slug: bakery.slug, wholesaleMinOrder: minOrder, products });
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/b2b-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bakeries: bakeryPayload,
          deliveryZones: normalizedZones,
          deliveryWindows: normalizedWindows.map((window) => ({
            ...window,
            capacity: Number(window.capacity)
          }))
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "ذخیرهٔ تنظیمات عمده‌فروشی ناموفق بود؛ دوباره تلاش کنید." });
        return;
      }
      const nextDraft = toDraft(result.settings as InitialSettings);
      setBakeries(nextDraft.bakeries);
      setZones(nextDraft.zones);
      setWindows(nextDraft.windows);
      setStatus({ type: "ok", text: result.message ?? "تنظیمات عمده‌فروشی ذخیره شد." });
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div>
        <h2 className="text-lg font-extrabold">قیمت عمده، حداقل سفارش و بازه‌های ارسال</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">
          برای هر محصول پلکان قیمت عمده بر اساس تعداد تعریف کنید (مثلاً ۲۰ و ۵۰ عدد)؛ حداقل سفارش عمدهٔ هر نانوایی و
          بازه‌های ارسال داخل کاشمر را با محدوده و ظرفیت هر بازه مشخص کنید. مبلغ و ظرفیت هنگام تأیید سفارش عمده روی
          سرور محاسبه و رزرو می‌شود.
        </p>
      </div>

      {status && (
        <p role="status" className={`rounded-xl px-4 py-3 text-xs leading-6 ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      {!initial && !initialError && (
        <p className="rounded-xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          تنظیمات عمده‌فروشی بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.
        </p>
      )}

      <div className="space-y-4">
        {bakeries.map((bakery) => (
          <details key={bakery.slug} className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-extrabold">
              <span>{bakery.name}</span>
              <span className="text-xs font-normal text-tart-muted">{bakery.products.length} محصول</span>
            </summary>

            <label className="mt-4 block max-w-xs">
              <span className={labelClass}>حداقل سفارش عمده (عدد)</span>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={bakery.wholesaleMinOrder}
                onChange={(event) => setBakeryMin(bakery.slug, event.target.value)}
                className={`${inputClass} text-left font-nums`}
              />
            </label>

            <div className="mt-4 space-y-3">
              {bakery.products.map((product) => {
                const preview = tiersPreview(product);
                return (
                  <div key={`${bakery.slug}-${product.name}`} className="rounded-xl border border-tart-charcoal/8 bg-white p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-extrabold">{product.name}</h3>
                      <span className="text-[11px] text-tart-muted">
                        قیمت پایه: <strong className="font-nums text-tart-charcoal">{formatToman(product.wholesalePrice)}</strong>
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-5 text-tart-muted">پیش‌نمایش: {preview}</p>

                    <div className="mt-3 space-y-2">
                      {product.tiers.map((tier, index) => (
                        <div key={`${product.name}-tier-${index}`} className="flex flex-wrap items-end gap-2">
                          <label className="w-32">
                            <span className={labelClass}>از تعداد</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={tier.minQty}
                              onChange={(event) => setTier(bakery.slug, product.name, index, "minQty", event.target.value)}
                              className={`${inputClass} text-left font-nums`}
                            />
                          </label>
                          <label className="w-40">
                            <span className={labelClass}>قیمت واحد (تومان)</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              value={tier.price}
                              onChange={(event) => setTier(bakery.slug, product.name, index, "price", event.target.value)}
                              className={`${inputClass} text-left font-nums`}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={product.tiers.length <= 1}
                            onClick={() => removeTier(bakery.slug, product.name, index)}
                            className="rounded-full border border-tart-red/20 px-3 py-2 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-40"
                          >
                            حذف پله
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => addTier(bakery.slug, product.name)}
                      className="mt-2 rounded-full border border-tart-charcoal/10 px-4 py-2 text-[11px] font-bold transition hover:border-tart-red/40"
                    >
                      افزودن پله
                    </button>
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>

      <div className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold">محدوده‌های داخل کاشمر</h3>
            <p className="mt-0.5 text-xs text-tart-muted">هر محدوده‌ای که بازهٔ ارسال عمده پوشش می‌دهد اینجا تعریف شود.</p>
          </div>
          <button type="button" onClick={addZone} className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold transition hover:border-tart-red/40">
            افزودن محدوده
          </button>
        </div>
        <div className="mt-3 space-y-2">
          {zones.map((zone, index) => (
            <div key={index} className="flex flex-wrap items-end gap-2">
              <label className="w-44">
                <span className={labelClass}>شناسه (انگلیسی)</span>
                <input
                  dir="ltr"
                  value={zone.id}
                  onChange={(event) => setZones((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, id: event.target.value } : row)))}
                  className={`${inputClass} text-left font-latin`}
                  placeholder="markazi"
                />
              </label>
              <label className="min-w-48 flex-1">
                <span className={labelClass}>نام محدوده</span>
                <input
                  value={zone.name}
                  onChange={(event) => setZones((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, name: event.target.value } : row)))}
                  className={inputClass}
                  placeholder="مرکز شهر"
                />
              </label>
              <button type="button" onClick={() => removeZone(zone.id)} className="rounded-full border border-tart-red/20 px-3 py-2 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8">
                حذف
              </button>
            </div>
          ))}
          {!zones.length && (
            <AdminEmptyState
              title="هنوز محدوده‌ای تعریف نشده است."
              description="محدوده‌های ارسال داخل کاشمر را با شناسه، نام و هزینه تعریف کنید تا در تسویه و بازه‌های عمده استفاده شوند."
              action={{ label: "افزودن محدوده", onClick: addZone }}
            />
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold">بازه‌های ارسال عمده</h3>
            <p className="mt-0.5 text-xs text-tart-muted">ظرفیت هر بازه برای هر روز است و با تأیید سفارش عمده رزرو می‌شود.</p>
          </div>
          <button type="button" onClick={addWindow} className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold transition hover:border-tart-red/40">
            افزودن بازه
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {windows.map((window, index) => (
            <div key={index} className="rounded-xl border border-tart-charcoal/8 bg-white p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label>
                  <span className={labelClass}>شناسه (انگلیسی)</span>
                  <input
                    dir="ltr"
                    value={window.id}
                    onChange={(event) => setWindows((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, id: event.target.value } : row)))}
                    className={`${inputClass} text-left font-latin`}
                    placeholder="wholesale-morning"
                  />
                </label>
                <label>
                  <span className={labelClass}>نام بازه</span>
                  <input
                    value={window.label}
                    onChange={(event) => setWindows((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, label: event.target.value } : row)))}
                    className={inputClass}
                    placeholder="صبح"
                  />
                </label>
                <label>
                  <span className={labelClass}>ساعت شروع</span>
                  <input
                    dir="ltr"
                    value={window.start}
                    onChange={(event) => setWindows((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, start: event.target.value } : row)))}
                    className={`${inputClass} text-left font-nums`}
                    placeholder="07:00"
                  />
                </label>
                <label>
                  <span className={labelClass}>ساعت پایان</span>
                  <input
                    dir="ltr"
                    value={window.end}
                    onChange={(event) => setWindows((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, end: event.target.value } : row)))}
                    className={`${inputClass} text-left font-nums`}
                    placeholder="10:00"
                  />
                </label>
                <label>
                  <span className={labelClass}>ظرفیت (عدد در روز)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={window.capacity}
                    onChange={(event) => setWindows((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, capacity: event.target.value } : row)))}
                    className={`${inputClass} text-left font-nums`}
                  />
                </label>
              </div>

              <fieldset className="mt-3">
                <legend className="text-xs font-bold">محدوده‌های تحت پوشش</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {zones.map((zone) => {
                    const checked = window.zoneIds.includes(zone.id);
                    return (
                      <label key={`${index}-${zone.id}`} className="flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-tart-cream px-3 py-1.5 text-[11px] font-bold">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => toggleWindowZone(index, zone.id, event.target.checked)}
                          className="h-3.5 w-3.5"
                        />
                        {zone.name || zone.id}
                      </label>
                    );
                  })}
                  {!zones.length && <span className="text-[11px] text-tart-muted">اول محدوده‌های کاشمر را تعریف کنید.</span>}
                </div>
              </fieldset>

              <p className="mt-2 text-[10px] leading-5 text-tart-muted">
                سفارش عمده فقط در همین ساعت‌ها و برای محدوده‌های انتخاب‌شده پذیرفته می‌شود؛ ظرفیت هر روز جداست و اگر تعداد سفارش‌های آن روز از ظرفیت بیشتر شود، سفارش روی سرور رد می‌شود.
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] text-tart-muted">
                  {window.zoneIds.length ? `${faNumber(window.zoneIds.length)} محدوده انتخاب شده` : "بدون محدوده"}
                </span>
                <button
                  type="button"
                  onClick={() => setWindows((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}
                  className="rounded-full border border-tart-red/20 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8"
                >
                  حذف بازه
                </button>
              </div>
            </div>
          ))}
          {!windows.length && (
            <AdminEmptyState
              title="هنوز بازهٔ ارسال عمده‌ای تعریف نشده است."
              description="بازه‌های تحویل عمده‌فروشی را با ساعت، ظرفیت روزانه و محدوده‌های تحت پوشش تعریف کنید."
              action={{ label: "افزودن بازه", onClick: addWindow }}
            />
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
        >
          {busy ? "در حال ذخیره…" : "ذخیرهٔ تنظیمات عمده‌فروشی"}
        </button>
      </div>
    </section>
  );
}
