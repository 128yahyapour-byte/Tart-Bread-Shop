"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { DeliverySlot } from "@/lib/delivery-slots";
import { faNumber, formatToman } from "@/lib/money";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

export type PhoneOrderProduct = {
  id: string;
  name: string;
  price: number;
  weightGrams: number | null;
  availableToday: boolean;
  remaining: number;
  minQty: number;
  maxQty: number;
};

export type PhoneOrderZone = {
  id: string;
  name: string;
  baseCost: number;
  freeDeliveryThreshold: number | null;
  cashOnDeliveryEnabled: boolean;
};

type SlotAvailability = {
  key: string;
  status: "idle" | "loading" | "loaded" | "error";
  slots: { slot: DeliverySlot; remaining: number }[];
};

type DiscountState = { ok: boolean; message: string; discount: number; code?: string } | null;

function normalizePhoneDigits(input: string): string {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  return String(input ?? "")
    .replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arDigits.indexOf(digit)))
    .replace(/[\s\-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

export default function PhoneOrderForm({
  products,
  zones,
  today,
  loadError
}: {
  products: PhoneOrderProduct[];
  zones: PhoneOrderZone[];
  today: string;
  loadError: string | null;
}) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<"pickup" | "courier">("pickup");
  const [date, setDate] = useState(today);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [address, setAddress] = useState("");
  const [slot, setSlot] = useState("");
  const [slotAvailability, setSlotAvailability] = useState<SlotAvailability>({ key: "", status: "idle", slots: [] });
  const [discountCode, setDiscountCode] = useState("");
  const [discount, setDiscount] = useState<DiscountState>(null);
  const [discountBusy, setDiscountBusy] = useState(false);
  const [cod, setCod] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedZone = zones.find((zone) => zone.id === zoneId);
  const codEnabled = method === "courier" && Boolean(selectedZone?.cashOnDeliveryEnabled);
  const paymentMethod: "cash_on_delivery" | "card_to_card" = codEnabled && cod ? "cash_on_delivery" : "card_to_card";

  const slotAvailabilityKey = `${date}|${method}`;
  const hasCurrentSlotAvailability = slotAvailability.key === slotAvailabilityKey;
  const availableSlots = hasCurrentSlotAvailability && slotAvailability.status === "loaded" ? slotAvailability.slots : [];

  const selectedItems = useMemo(() => products
    .map((product) => ({ ...product, qty: quantities[product.id] ?? 0 }))
    .filter((product) => product.qty > 0), [products, quantities]);
  const subtotal = selectedItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const shippingEstimate = method === "courier" && selectedZone
    ? selectedZone.freeDeliveryThreshold !== null && subtotal >= selectedZone.freeDeliveryThreshold
      ? 0
      : selectedZone.baseCost
    : 0;
  const discountAmount = discount?.ok ? discount.discount : 0;
  const total = Math.max(0, subtotal - discountAmount + shippingEstimate);

  useEffect(() => {
    const key = `${date}|${method}`;
    if (!date) {
      setSlotAvailability({ key: "", status: "idle", slots: [] });
      setSlot("");
      return;
    }
    const controller = new AbortController();
    setSlotAvailability({ key, status: "loading", slots: [] });
    setSlot("");
    fetch(`/api/delivery-slots?date=${encodeURIComponent(date)}&method=${method}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "بررسی ظرفیت بازه‌ها انجام نشد.");
        const available = (result.slots ?? []) as { slot: DeliverySlot; remaining: number }[];
        setSlotAvailability({ key, status: "loaded", slots: available });
        setSlot(available[0]?.slot ?? "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setSlotAvailability({ key, status: "error", slots: [] });
      });
    return () => controller.abort();
  }, [date, method]);

  function maxAllowed(product: PhoneOrderProduct): number {
    return product.remaining < 0 ? product.maxQty : Math.min(product.maxQty, product.remaining);
  }

  function isPurchasable(product: PhoneOrderProduct): boolean {
    return product.availableToday && product.price > 0 && (product.remaining < 0 || product.remaining >= product.minQty);
  }

  function changeQty(product: PhoneOrderProduct, direction: 1 | -1) {
    if (!isPurchasable(product)) return;
    setDiscount(null);
    setQuantities((previous) => {
      const current = previous[product.id] ?? 0;
      const limit = maxAllowed(product);
      let next = current;
      if (direction > 0) next = current === 0 ? product.minQty : current + 1;
      else next = current <= product.minQty ? 0 : current - 1;
      next = Math.max(0, Math.min(next, limit));
      if (next > 0 && next < product.minQty) next = product.minQty;
      return { ...previous, [product.id]: next };
    });
  }

  function stockChip(product: PhoneOrderProduct): { label: string; className: string } {
    if (!product.availableToday) return { label: "امروز پخت نمی‌شود", className: "bg-tart-charcoal/8 text-tart-muted" };
    if (product.price <= 0) return { label: "قیمت روز تماس", className: "bg-tart-gold/15 text-tart-brown" };
    if (product.remaining === 0) return { label: "تمام شده", className: "bg-tart-red/10 text-tart-red-dark" };
    if (product.remaining > 0 && product.remaining <= 5) {
      return { label: `فقط ${faNumber(product.remaining)} عدد`, className: "bg-tart-gold/15 text-tart-brown" };
    }
    if (product.remaining < 0) return { label: "موجودی نامحدود", className: "bg-tart-green/10 text-tart-green" };
    return { label: `موجودی ${faNumber(product.remaining)}`, className: "bg-tart-green/10 text-tart-green" };
  }

  async function applyDiscount(): Promise<{ ok: boolean; message: string; discount: number; code?: string }> {
    const code = discountCode.trim();
    if (!code) return { ok: false, message: "کد تخفیف را وارد کنید.", discount: 0 };
    if (!selectedItems.length) return { ok: false, message: "اول محصول انتخاب کنید.", discount: 0 };
    setDiscountBusy(true);
    try {
      const response = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          itemCounts: selectedItems.map((item) => ({ productId: item.id, qty: item.qty })),
          deliveryMethod: method,
          zoneId: method === "courier" ? zoneId : ""
        })
      });
      const result = await response.json();
      const next: DiscountState = {
        ok: Boolean(result.ok),
        message: result.message ?? (result.ok ? "کد تخفیف تأیید شد." : "کد تخفیف پذیرفته نشد."),
        discount: Number(result.discount) || 0,
        ...(result.ok ? { code: code.toUpperCase() } : {})
      };
      setDiscount(next);
      return next;
    } catch {
      const failed = { ok: false, message: "اعتبارسنجی کد انجام نشد؛ دوباره تلاش کنید.", discount: 0 };
      setDiscount(failed);
      return failed;
    } finally {
      setDiscountBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    const name = customerName.trim();
    if (name.length < 2) {
      showAdminToast("err", "نام و نام خانوادگی را وارد کنید.");
      return;
    }
    const phone = normalizePhoneDigits(customerPhone);
    if (!/^09\d{9}$/.test(phone)) {
      showAdminToast("err", "شمارهٔ موبایل معتبر نیست.");
      return;
    }
    if (!selectedItems.length) {
      showAdminToast("err", "حداقل یک محصول و تعداد آن را انتخاب کنید.");
      return;
    }
    if (method === "courier" && !zoneId) {
      showAdminToast("err", "محدودهٔ ارسال را انتخاب کنید.");
      return;
    }
    if (method === "courier" && address.trim().length < 10) {
      showAdminToast("err", "نشانی کامل تحویل را وارد کنید.");
      return;
    }
    if (!date) {
      showAdminToast("err", "روز تحویل را انتخاب کنید.");
      return;
    }
    if (!hasCurrentSlotAvailability || slotAvailability.status === "loading") {
      showAdminToast("err", "در حال بررسی ظرفیت بازه‌های تحویل هستیم؛ کمی صبر کنید.");
      return;
    }
    if (slotAvailability.status === "error") {
      showAdminToast("err", "بررسی ظرفیت بازه‌های تحویل انجام نشد؛ دوباره روز را انتخاب کنید.");
      return;
    }
    if (!availableSlots.some((entry) => entry.slot === slot)) {
      showAdminToast("err", "برای این روز و روش تحویل، بازهٔ در دسترس انتخاب کنید.");
      return;
    }

    let codeToSend = "";
    if (discountCode.trim()) {
      const typedCode = discountCode.trim().toUpperCase();
      const current = discount?.ok && discount.code === typedCode ? discount : await applyDiscount();
      if (!current.ok) {
        showAdminToast("err", current.message);
        return;
      }
      codeToSend = current.code ?? typedCode;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/admin/phone-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: { name, phone },
          items: selectedItems.map((item) => ({ productId: item.id, qty: item.qty })),
          delivery: {
            method,
            date,
            slot,
            zoneId: method === "courier" ? zoneId : "",
            address: method === "courier" ? address.trim() : ""
          },
          discountCode: codeToSend,
          paymentMethod
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "ثبت سفارش تلفنی انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      router.push(`/admin/orders/${result.orderId}`);
      router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-5"
    >
      {loadError && <p role="alert" className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{loadError}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="phone-customer-title">
            <h2 id="phone-customer-title" className="mb-4 text-base font-extrabold">اطلاعات مشتری</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>نام و نام خانوادگی</span>
                <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} className={inputClass} autoComplete="off" required />
              </label>
              <label className="block">
                <span className={labelClass}>شمارهٔ موبایل</span>
                <input
                  dir="ltr"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="09123456789"
                  className={`${inputClass} text-left font-nums`}
                  autoComplete="off"
                  required
                />
              </label>
            </div>
            <p className="mt-3 text-xs leading-6 text-tart-muted">شمارهٔ موبایل برای هماهنگی تحویل و پیگیری سفارش استفاده می‌شود؛ مشتری می‌تواند با همان شماره و کد پیگیری، وضعیت سفارش را ببیند.</p>
          </section>

          <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="phone-products-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="phone-products-title" className="text-base font-extrabold">محصولات و تعداد</h2>
                <p className="mt-1 text-xs text-tart-muted">موجودی روزانه همانند فروشگاه بررسی می‌شود؛ محصولات ناموجود یا بدون قیمت قابل افزودن نیستند.</p>
              </div>
              <span className="text-xs text-tart-muted">{faNumber(selectedItems.length)} قلم انتخاب‌شده</span>
            </div>
            {products.length === 0 ? (
              <AdminEmptyState
                title="محصول فعالی برای ثبت سفارش وجود ندارد."
                description="برای ثبت سفارش تلفنی، ابتدا یک محصول فعال با قیمت در بخش محصولات بسازید."
                action={{ label: "افزودن محصول", href: "/admin/products/new" }}
              />
            ) : (
              <div className="divide-y divide-tart-charcoal/8">
                {products.map((product) => {
                  const qty = quantities[product.id] ?? 0;
                  const purchasable = isPurchasable(product);
                  const chip = stockChip(product);
                  const limit = maxAllowed(product);
                  return (
                    <div key={product.id} className="flex flex-wrap items-center gap-3 py-3.5 sm:flex-nowrap">
                      <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-tart-wheat">
                        <svg viewBox="0 0 120 96" className="h-7 w-9">
                          <ellipse cx="60" cy="86" rx="34" ry="4" style={{ fill: "var(--admin-bread-shadow)" }} opacity=".12" />
                          <path d="M20 56c3-17 15-29 35-31 20-2 35 9 38 27 2 15-10 25-35 27-24 2-40-7-38-23Z" style={{ fill: "var(--admin-bread-fill)" }} />
                          <path d="m44 40 5-4m14 3 4 5m-29 11 5-4" fill="none" style={{ stroke: "var(--admin-bread-detail)" }} strokeWidth="3" strokeLinecap="round" opacity=".6" />
                        </svg>
                      </span>
                      <div className="min-w-0 flex-1">
                        <strong className="block text-sm">{product.name}</strong>
                        <span className="mt-0.5 block text-[11px] leading-5 text-tart-muted">
                          {product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}
                          {product.weightGrams ? ` · ${faNumber(product.weightGrams)} گرم` : ""}
                          {product.minQty > 1 ? ` · حداقل سفارش ${faNumber(product.minQty)}` : ""}
                        </span>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${chip.className}`}>{chip.label}</span>
                      <div className="flex items-center gap-1.5" role="group" aria-label={`تعداد ${product.name}`}>
                        <button
                          type="button"
                          onClick={() => changeQty(product, -1)}
                          disabled={!purchasable || qty <= 0}
                          aria-label={`کم کردن تعداد ${product.name}`}
                          className="grid h-9 w-9 place-items-center rounded-full border border-tart-charcoal/10 text-lg font-bold transition hover:border-tart-red/40 disabled:opacity-35"
                        >
                          −
                        </button>
                        <output className="w-9 text-center font-nums text-sm font-extrabold" aria-live="polite">{faNumber(qty)}</output>
                        <button
                          type="button"
                          onClick={() => changeQty(product, 1)}
                          disabled={!purchasable || qty >= limit}
                          aria-label={`زیاد کردن تعداد ${product.name}`}
                          className="grid h-9 w-9 place-items-center rounded-full border border-tart-charcoal/10 text-lg font-bold transition hover:border-tart-red/40 disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="phone-delivery-title">
            <div>
              <h2 id="phone-delivery-title" className="text-base font-extrabold">تحویل</h2>
              <p className="mt-1 text-xs text-tart-muted">بازه‌های تحویل فقط وقتی نمایش داده می‌شوند که هنوز ظرفیت داشته باشند.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`cursor-pointer rounded-2xl border p-4 ${method === "pickup" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                <input
                  type="radio"
                  name="delivery-method"
                  checked={method === "pickup"}
                  onChange={() => {
                    setMethod("pickup");
                    setCod(false);
                  }}
                  className="sr-only"
                />
                <strong className="block text-sm">تحویل حضوری از مجتمع</strong>
                <small className="text-xs leading-6 text-tart-muted">کاشمر، بلوار سید مرتضی، انتهای میلان — هر روز ۶ تا ۲۲</small>
              </label>
              <label className={`cursor-pointer rounded-2xl border p-4 ${method === "courier" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"} ${!zones.length ? "opacity-60" : ""}`}>
                <input
                  type="radio"
                  name="delivery-method"
                  checked={method === "courier"}
                  onChange={() => setMethod("courier")}
                  disabled={!zones.length}
                  className="sr-only"
                />
                <strong className="block text-sm">ارسال با پیک در کاشمر</strong>
                <small className="block text-xs leading-6 text-tart-muted">{zones.length ? "محدوده و نشانی تحویل را وارد کنید" : "محدودهٔ ارسال هنوز پیکربندی نشده است"}</small>
              </label>
            </div>

            {method === "courier" && zones.length > 0 && (
              <>
                <label className="block">
                  <span className={labelClass}>محدودهٔ ارسال</span>
                  <select
                    value={zoneId}
                    onChange={(event) => {
                      setZoneId(event.target.value);
                      const zone = zones.find((item) => item.id === event.target.value);
                      if (!zone?.cashOnDeliveryEnabled) setCod(false);
                    }}
                    className={inputClass}
                  >
                    <option value="">انتخاب محدوده…</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>{zone.name} — هزینهٔ پیک: {formatToman(zone.baseCost, false)} تومان</option>
                    ))}
                  </select>
                  {selectedZone && (
                    <small className="mt-1 block text-xs text-tart-muted">
                      {selectedZone.cashOnDeliveryEnabled ? "پرداخت در محل در این محدوده فعال است." : "پرداخت در محل در این محدوده فعال نیست."}
                    </small>
                  )}
                </label>
                <label className="block">
                  <span className={labelClass}>نشانی کامل تحویل</span>
                  <textarea rows={3} value={address} onChange={(event) => setAddress(event.target.value)} className={inputClass} placeholder="کاشمر، …" required />
                </label>
              </>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>روز تحویل</span>
                <JalaliDatePicker
                  value={date}
                  onChange={setDate}
                  min={today}
                  showClosures
                  className={`${inputClass} text-left font-nums`}
                  ariaLabel="انتخاب روز تحویل سفارش تلفنی"
                />
              </label>
              <label className="block">
                <span className={labelClass}>بازهٔ تحویل</span>
                <select
                  value={slot}
                  onChange={(event) => setSlot(event.target.value)}
                  className={inputClass}
                  disabled={!hasCurrentSlotAvailability || slotAvailability.status !== "loaded" || !availableSlots.length}
                >
                  <option value="">انتخاب بازهٔ در دسترس…</option>
                  {availableSlots.map((entry) => (
                    <option key={entry.slot} value={entry.slot}>{entry.slot} — {faNumber(entry.remaining)} جای خالی</option>
                  ))}
                </select>
                <p role="status" className="mt-1 text-xs leading-6 text-tart-muted">
                  {!date
                    ? "روز تحویل را انتخاب کنید تا ظرفیت بازه‌ها بررسی شود."
                    : !hasCurrentSlotAvailability || slotAvailability.status === "loading"
                      ? "در حال بررسی ظرفیت بازه‌ها…"
                      : slotAvailability.status === "error"
                        ? "بررسی ظرفیت این روز انجام نشد."
                        : availableSlots.length
                          ? "فقط بازه‌هایی نمایش داده می‌شوند که هنوز ظرفیت دارند."
                          : "برای این روز و روش تحویل، بازهٔ خالی موجود نیست؛ روز یا روش دیگری انتخاب کنید."}
                </p>
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="phone-discount-title">
            <h2 id="phone-discount-title" className="mb-3 text-base font-extrabold">کد تخفیف</h2>
            <div className="flex gap-2">
              <input
                dir="ltr"
                value={discountCode}
                onChange={(event) => {
                  setDiscountCode(event.target.value);
                  setDiscount(null);
                }}
                placeholder="کد تخفیف"
                className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-left text-sm"
              />
              <button
                type="button"
                disabled={discountBusy || !discountCode.trim() || !selectedItems.length}
                onClick={() => void applyDiscount()}
                className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {discountBusy ? "بررسی…" : "بررسی"}
              </button>
            </div>
            <p className="mt-2 text-xs leading-6 text-tart-muted">کد تخفیف با همان قواعد فروشگاه بررسی می‌شود و اعتبارش هنگام ثبت نهایی دوباره سمت سرور کنترل می‌شود.</p>
            {discount && (
              <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-xs leading-6 ${discount.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
                {discount.message}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="phone-payment-title">
            <h2 id="phone-payment-title" className="mb-2 text-base font-extrabold">یادداشت پرداخت</h2>
            <label className={`flex items-start gap-2.5 text-sm leading-7 ${codEnabled ? "cursor-pointer" : "opacity-70"}`}>
              <input
                type="checkbox"
                checked={codEnabled && cod}
                disabled={!codEnabled}
                onChange={(event) => setCod(event.target.checked)}
                className="mt-1.5 h-4 w-4"
              />
              <span>
                <strong className="block">پرداخت در محل (نقدی هنگام تحویل)</strong>
                <small className="block text-xs leading-6 text-tart-muted">
                  {method === "pickup"
                    ? "برای تحویل حضوری، پرداخت کارت‌به‌کارت ثبت می‌شود."
                    : !selectedZone
                      ? "اول محدودهٔ ارسال را انتخاب کنید."
                      : !selectedZone.cashOnDeliveryEnabled
                        ? "پرداخت در محل در این محدوده فعال نیست؛ کارت‌به‌کارت ثبت می‌شود."
                        : cod
                          ? "مشتری هزینهٔ سفارش را هنگام تحویل به پیک می‌پردازد."
                          : "بدون تیک، سفارش به‌صورت کارت‌به‌کارت ثبت می‌شود."}
                </small>
              </span>
            </label>
            <p className="mt-3 rounded-xl border border-dashed border-tart-gold/40 bg-tart-gold/8 px-3 py-2 text-xs leading-6 text-tart-brown">
              پرداخت آنلاین در این فرم فعال نیست؛ سفارش تلفنی فقط با کارت‌به‌کارت یا پرداخت در محل ثبت می‌شود.
            </p>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">خلاصهٔ سفارش</h2>
            {selectedItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-tart-charcoal/15 px-3 py-5 text-center text-xs leading-6 text-tart-muted">هنوز محصولی انتخاب نشده است.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {selectedItems.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3">
                    <span>{item.name} × {faNumber(item.qty)}</span>
                    <span className="font-nums">{formatToman(item.price * item.qty, false)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-sm">
              <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><span className="font-nums">{formatToman(subtotal, false)}</span></div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-tart-green">
                  <span>تخفیف {discountCode.trim() ? `(${discountCode.trim().toUpperCase()})` : ""}</span>
                  <span className="font-nums">− {formatToman(discountAmount, false)}</span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-tart-muted">ارسال</span>
                <span className="text-left text-xs">
                  {method === "pickup" ? "حضوری — بدون هزینه" : selectedZone ? `${selectedZone.name} — ${formatToman(shippingEstimate, false)} تومان` : "محدوده انتخاب نشده"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-tart-muted">زمان تحویل</span>
                <span className="text-left text-xs">{slot || "—"} · {date || "—"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-tart-muted">پرداخت</span>
                <span className="text-left text-xs">{paymentMethod === "cash_on_delivery" ? "پرداخت در محل" : "کارت‌به‌کارت"}</span>
              </div>
              <div className="flex justify-between border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
                <span>مبلغ نهایی</span>
                <span className="font-nums text-tart-red">{formatToman(total, false)} تومان</span>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="mt-4 w-full rounded-full bg-tart-red py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
            >
              {busy ? "در حال ثبت…" : "ثبت سفارش تلفنی"}
            </button>
            <p className="mt-3 text-[11px] leading-6 text-tart-muted">سفارش با منبع «تلفنی» ثبت می‌شود و صفحهٔ جزئیات همان سفارش باز می‌شود. سفارش بعد از ثبت، «جدید» است تا از همان صفحه تأیید شود.</p>
            <Link href="/admin/orders" className="mt-3 block text-center text-xs font-bold text-tart-red-dark">انصراف و بازگشت به سفارش‌ها</Link>
          </div>
        </aside>
      </div>
    </form>
  );
}
