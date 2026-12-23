"use client";

import { useState, type FormEvent } from "react";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

type FormProduct = {
  name: string;
  breadLabel: string;
  priceLabel: string;
  stock: number;
  stockLabel: string;
};

const inputClass = "mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal";
const labelClass = "block text-xs font-bold";

function normalizePhone(input: string): string {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  return String(input ?? "")
    .replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arDigits.indexOf(digit)))
    .replace(/[\s-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

function faNumber(value: number): string {
  return value.toLocaleString("fa-IR", { useGrouping: false });
}

export default function WholesaleRequestForm({
  bakerySlug,
  bakeryName,
  minDate,
  products
}: {
  bakerySlug: string;
  bakeryName: string;
  minDate: string;
  products: FormProduct[];
}) {
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "courier">("pickup");
  const [date, setDate] = useState("");
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ trackingCode: string; message: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setResult(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) return setError("نام و نام خانوادگی را وارد کنید.");
    const trimmedBusiness = business.trim();
    if (trimmedBusiness.length < 2) return setError("نام کسب‌وکار را وارد کنید.");
    const normalizedPhone = normalizePhone(phone);
    if (!/^0\d{10}$/.test(normalizedPhone)) {
      return setError("شمارهٔ تلفن معتبر نیست؛ ۱۱ رقم و با ۰ شروع شود.");
    }

    const chosen: { name: string; quantity: number }[] = [];
    for (let index = 0; index < products.length; index += 1) {
      const raw = (quantities[index] ?? "").trim();
      if (!raw) continue;
      const product = products[index];
      const quantity = Number(raw);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return setError(`تعداد «${product.name}» را درست وارد کنید.`);
      }
      if (quantity > product.stock) {
        return setError(`تعداد «${product.name}» از موجودی روز بیشتر است؛ حداکثر ${faNumber(product.stock)} عدد.`);
      }
      chosen.push({ name: product.name, quantity });
    }
    if (!chosen.length) return setError("دست‌کم یک محصول و تعداد آن را انتخاب کنید.");
    if (!date) return setError("تاریخ تحویل را انتخاب کنید.");

    setBusy(true);
    try {
      const response = await fetch("/api/b2b/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          business: trimmedBusiness,
          phone: normalizedPhone,
          bakery: bakerySlug,
          items: chosen,
          deliveryMethod,
          date
        })
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? "ثبت درخواست عمده‌فروشی انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setResult({
        trackingCode: String(data.trackingCode),
        message: String(data.message ?? "درخواست عمده‌فروشی ثبت شد؛ کد پیگیری را نگه دارید.")
      });
      setQuantities({});
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="text-lg font-extrabold">درخواست عمده‌فروشی</h2>
      <p className="mt-1 text-xs leading-6 text-tart-muted">
        مشخصات را بنویسید؛ کد پیگیری همین‌جا نمایش داده می‌شود و درخواست برای بررسی به نانوایی می‌رسد.
      </p>

      <div className="mt-4 space-y-3">
        <label className={labelClass}>
          نام و نام خانوادگی
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            autoComplete="name"
            required
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          نام کسب‌وکار
          <input
            value={business}
            onChange={(event) => setBusiness(event.target.value)}
            maxLength={150}
            autoComplete="organization"
            required
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          تلفن
          <input
            type="tel"
            dir="ltr"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            maxLength={20}
            placeholder="۰۹۱۲۳۴۵۶۷۸۹"
            required
            className={`${inputClass} text-left`}
          />
        </label>
        <div>
          <span className={labelClass}>نانوایی</span>
          <p className="mt-1.5 rounded-xl border border-tart-charcoal/8 bg-tart-cream px-3.5 py-2.5 text-sm font-bold">
            {bakeryName}
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className={labelClass}>محصولات و تعداد</legend>
          {products.map((product, index) => (
            <div
              key={`${product.name}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold">{product.name}</p>
                <p className="mt-0.5 text-[11px] leading-5 text-tart-muted">
                  {product.breadLabel} · قیمت عمده: {product.priceLabel} · {product.stockLabel}
                </p>
              </div>
              <input
                type="number"
                min={0}
                max={product.stock > 0 ? product.stock : 0}
                step={1}
                inputMode="numeric"
                disabled={product.stock <= 0}
                aria-label={`تعداد ${product.name}`}
                placeholder="تعداد"
                value={quantities[index] ?? ""}
                onChange={(event) =>
                  setQuantities((current) => ({ ...current, [index]: event.target.value }))
                }
                className="w-20 shrink-0 rounded-lg border border-tart-charcoal/10 bg-white px-2.5 py-2 text-center text-sm font-nums disabled:opacity-50"
              />
            </div>
          ))}
        </fieldset>

        <label className={labelClass}>
          تحویل حضوری یا پیک
          <select
            value={deliveryMethod}
            onChange={(event) => setDeliveryMethod(event.target.value === "courier" ? "courier" : "pickup")}
            className={inputClass}
          >
            <option value="pickup">حضوری از مجتمع</option>
            <option value="courier">پیک در کاشمر</option>
          </select>
        </label>
        <label className={labelClass}>
          تاریخ
          <JalaliDatePicker
            value={date}
            onChange={setDate}
            min={minDate}
            showClosures
            className={`${inputClass} text-left`}
            ariaLabel="انتخاب تاریخ تحویل"
          />
        </label>
        <p className="text-[11px] leading-5 text-tart-muted">امروز یا روزهای بعد؛ تاریخ به وقت تهران و به تقویم شمسی.</p>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-tart-red/8 p-3 text-xs leading-6 text-tart-red-dark">
          {error}
        </p>
      )}
      {result && (
        <div role="status" className="mt-4 rounded-xl border border-tart-green/25 bg-tart-green/8 p-3 text-xs leading-6 text-tart-green">
          <p className="font-bold">{result.message}</p>
          <p className="mt-1">
            کد پیگیری:{" "}
            <strong dir="ltr" className="font-latin font-nums">
              {result.trackingCode}
            </strong>
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
      >
        {busy ? "در حال ثبت…" : "ثبت درخواست عمده‌فروشی"}
      </button>
    </form>
  );
}
