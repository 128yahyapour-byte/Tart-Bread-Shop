"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { faNumber, formatToman } from "@/lib/money";
import RestoreProductButton from "@/components/admin/RestoreProductButton";

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  price: number | null;
  daily_stock: number | null;
  is_available_today: boolean | null;
  is_active: boolean | null;
  is_featured: boolean | null;
  categories?: { name?: string | null } | null;
  product_images?: { url: string; is_cover?: boolean | null }[] | null;
};

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .trim();
}

function parseWholeNumber(value: string): number | null {
  const normalized = toAsciiDigits(value);
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export default function ProductQuickEditRow({
  product,
  usedToday,
  selected = false,
  onSelectChange
}: {
  product: ProductRow;
  usedToday: number;
  selected?: boolean;
  onSelectChange?: (checked: boolean) => void;
}) {
  const router = useRouter();
  const initialPrice = Number(product.price ?? 0);
  const initialStock = Number(product.daily_stock ?? 0);
  const initialAvailable = Boolean(product.is_available_today);

  const [price, setPrice] = useState(String(initialPrice));
  const [dailyStock, setDailyStock] = useState(String(initialStock));
  const [availableToday, setAvailableToday] = useState(initialAvailable);
  const [savedPrice, setSavedPrice] = useState(initialPrice);
  const [savedStock, setSavedStock] = useState(initialStock);
  const [savedAvailable, setSavedAvailable] = useState(initialAvailable);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // پس از تغییر دسته‌ای در فهرست، مقادیر تازهٔ سرور داخل ردیف دیده شوند.
  useEffect(() => {
    const nextPrice = Number(product.price ?? 0);
    const nextStock = Number(product.daily_stock ?? 0);
    const nextAvailable = Boolean(product.is_available_today);
    setPrice(String(nextPrice));
    setSavedPrice(nextPrice);
    setDailyStock(String(nextStock));
    setSavedStock(nextStock);
    setAvailableToday(nextAvailable);
    setSavedAvailable(nextAvailable);
  }, [product.price, product.daily_stock, product.is_available_today]);

  const cover = product.product_images?.find((image) => image.is_cover) ?? product.product_images?.[0];
  const dirty =
    price.trim() !== String(savedPrice) ||
    dailyStock.trim() !== String(savedStock) ||
    availableToday !== savedAvailable;

  const remaining = savedStock === 0 ? -1 : Math.max(0, savedStock - usedToday);
  const remainingLabel = remaining === -1 ? "نامحدود" : remaining > 0 ? faNumber(remaining) : "ناموجود";

  async function save() {
    setStatus(null);
    const parsedPrice = parseWholeNumber(price);
    if (parsedPrice === null) {
      setStatus({ type: "err", text: "قیمت باید عدد صحیح صفر یا بیشتر باشد." });
      return;
    }
    const parsedStock = parseWholeNumber(dailyStock);
    if (parsedStock === null) {
      setStatus({ type: "err", text: "سقف موجودی روزانه باید عدد صحیح صفر یا بیشتر باشد." });
      return;
    }

    const payload: Record<string, number | boolean> = {};
    if (parsedPrice !== savedPrice) payload.price = parsedPrice;
    if (parsedStock !== savedStock) payload.daily_stock = parsedStock;
    if (availableToday !== savedAvailable) payload.is_available_today = availableToday;
    if (!Object.keys(payload).length) {
      setPrice(String(parsedPrice));
      setDailyStock(String(parsedStock));
      setStatus({ type: "ok", text: "تغییری برای ذخیره نبود." });
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setStatus({ type: "err", text: result?.message ?? "ذخیرهٔ محصول ناموفق بود." });
        return;
      }
      setSavedPrice(parsedPrice);
      setSavedStock(parsedStock);
      setSavedAvailable(availableToday);
      setPrice(String(parsedPrice));
      setDailyStock(String(parsedStock));
      setStatus({ type: "ok", text: result.message ?? "محصول ذخیره شد." });
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ذخیرهٔ محصول ناموفق بود؛ اتصال را بررسی کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <tr className="border-b border-tart-charcoal/4 align-top hover:bg-tart-cream/60">
        <td className="p-3 align-top">
          <input
            type="checkbox"
            checked={Boolean(selected)}
            onChange={(event) => onSelectChange?.(event.target.checked)}
            aria-label={`انتخاب ${product.name} برای تغییر دسته‌ای`}
            className="h-4 w-4 accent-[#d92626]"
          />
        </td>
        <td className="p-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-xl border border-tart-charcoal/8 bg-white">
              {cover?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover.url} alt={product.name} className="h-full w-full object-contain p-1" loading="lazy" />
              ) : (
                <span className="font-latin text-[8px] font-bold text-tart-brown/50">TART</span>
              )}
            </span>
            <span className="min-w-0">
              <Link href={`/admin/products/${product.id}`} className="font-bold hover:text-tart-red">{product.name}</Link>
              <span dir="ltr" className="block font-latin text-[10px] text-tart-muted">{product.slug}</span>
              {product.is_featured && <span className="mt-1 inline-block rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">ویژه</span>}
            </span>
          </div>
        </td>
        <td className="p-3 text-xs">{product.categories?.name ?? "—"}</td>
        <td className="p-3">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              aria-label={`قیمت ${product.name} به تومان`}
              className="w-24 rounded-lg border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-left font-nums text-xs"
            />
            <span className="text-[10px] text-tart-muted">تومان</span>
          </div>
          <p className="mt-1 font-nums text-[10px] text-tart-muted">{savedPrice > 0 ? formatToman(savedPrice, false) : "قیمت روز"}</p>
        </td>
        <td className="p-3">
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={dailyStock}
            onChange={(event) => setDailyStock(event.target.value)}
            aria-label={`سقف موجودی روزانه ${product.name}`}
            className="w-20 rounded-lg border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-left font-nums text-xs"
          />
          <p className="mt-1 font-nums text-[10px] text-tart-muted">باقی‌ماندهٔ امروز: {remainingLabel}</p>
        </td>
        <td className="p-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={availableToday}
              onChange={(event) => setAvailableToday(event.target.checked)}
              className="h-4 w-4"
            />
            امروز موجود است
          </label>
          <span className={`mt-1.5 block w-fit rounded-full px-2.5 py-1 text-[10px] font-bold ${product.is_active ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"}`}>
            {product.is_active ? "فعال" : "غیرفعال"}
          </span>
        </td>
        <td className="p-3 text-left">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {!product.is_active && <RestoreProductButton productId={product.id} productName={product.name} />}
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy || !dirty}
              className="rounded-full bg-tart-red px-4 py-1.5 text-[11px] font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
            >
              {busy ? "…" : "ذخیره"}
            </button>
            <Link href={`/admin/products/${product.id}`} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red">
              ویرایش
            </Link>
          </div>
        </td>
      </tr>
      {status && (
        <tr>
          <td colSpan={7} className="px-3 pb-3">
            <p
              role="status"
              aria-live="polite"
              className={`rounded-xl px-3 py-2 text-xs ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
            >
              {status.text}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
