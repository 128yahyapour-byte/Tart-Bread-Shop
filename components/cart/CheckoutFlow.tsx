"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { formatToman, faNumber } from "@/lib/money";
import type { CardPaymentDetails } from "@/lib/payment-details";
import { LOYALTY_TOMAN_PER_EARNED_POINT, LOYALTY_TOMAN_PER_POINT } from "@/lib/loyalty";
import {
  REFERRAL_DISCOUNT_TOMAN,
  normalizeReferralCode,
  referralDiscountForSubtotal
} from "@/lib/referrals";

type DeliveryZone = {
  id: string;
  name: string;
  baseCost: number;
  freeDeliveryThreshold: number | null;
  cashOnDeliveryEnabled: boolean;
};

type LoyaltyQuote = {
  subtotal: number;
  promoDiscount: number;
  pointsBalance: number;
  maxRedeemablePoints: number;
  pointsToRedeem: number;
  pointsDiscount: number;
};

export default function CheckoutFlow({
  session,
  zones,
  onlinePaymentAvailable,
  cardPaymentDetails,
  initialReferralCode = "",
  referralLocked = false
}: {
  session: { name: string; phone: string; email: string | null } | null;
  zones: DeliveryZone[];
  onlinePaymentAvailable: boolean;
  cardPaymentDetails: CardPaymentDetails;
  initialReferralCode?: string;
  referralLocked?: boolean;
}) {
  const router = useRouter();
  const { items, clear, ready } = useCart();
  const [step, setStep] = useState(1);
  const [contact, setContact] = useState({
    name: session?.name ?? "",
    phone: session?.phone ?? "",
    email: session?.email ?? ""
  });
  const [savedAddresses, setSavedAddresses] = useState<{ id: string; title: string | null; full_address: string }[]>([]);
  const [delivery, setDelivery] = useState({
    method: "pickup" as "pickup" | "courier",
    address: "",
    zoneId: zones[0]?.id ?? "",
    slot: "",
    date: "",
    notes: ""
  });
  const [paymentMethod, setPaymentMethod] = useState<"card_to_card" | "cash_on_delivery" | "online">("card_to_card");
  const [discountCode, setDiscountCode] = useState("");
  const [discount, setDiscount] = useState<{ ok: boolean; message: string; discount: number; typeLabel?: string } | null>(null);
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [referral, setReferral] = useState<{ ok: boolean; message: string; discount: number; code?: string } | null>(
    initialReferralCode
      ? {
          ok: true,
          message: "کد معرف دوست شما ثبت شده و روی اولین سفارش اعمال می‌شود.",
          discount: 0,
          code: initialReferralCode
        }
      : null
  );
  const [referralBusy, setReferralBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [discountBusy, setDiscountBusy] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [slotAvailability, setSlotAvailability] = useState<{
    key: string;
    status: "idle" | "loading" | "loaded" | "error";
    slots: { slot: string; remaining: number }[];
  }>({ key: "", status: "idle", slots: [] });
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [loyaltyQuote, setLoyaltyQuote] = useState<LoyaltyQuote | null>(null);
  const [loyaltyQuoteStatus, setLoyaltyQuoteStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [loyaltyQuoteError, setLoyaltyQuoteError] = useState<string | null>(null);
  const appliedDiscountCode = discount?.ok ? discountCode : "";
  const appliedReferralCode = referral?.ok ? referral.code ?? referralCode : "";

  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (session) {
      fetch("/api/account/addresses")
        .then((response) => response.json())
        .then((result) => {
          if (result.ok) setSavedAddresses(result.addresses ?? []);
        })
        .catch(() => null);
    }
  }, [session]);

  useEffect(() => {
    const key = `${delivery.date}|${delivery.method}`;
    if (!delivery.date) {
      setSlotAvailability({ key: "", status: "idle", slots: [] });
      setDelivery((current) => current.slot ? { ...current, slot: "" } : current);
      return;
    }

    const controller = new AbortController();
    setSlotAvailability({ key, status: "loading", slots: [] });
    setDelivery((current) => current.slot ? { ...current, slot: "" } : current);
    fetch(`/api/delivery-slots?date=${encodeURIComponent(delivery.date)}&method=${delivery.method}`, {
      cache: "no-store",
      signal: controller.signal
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "بررسی ظرفیت بازه‌ها انجام نشد.");
        const available = (result.slots ?? []) as { slot: string; remaining: number }[];
        setSlotAvailability({ key, status: "loaded", slots: available });
        setDelivery((current) => ({ ...current, slot: available[0]?.slot ?? "" }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setSlotAvailability({ key, status: "error", slots: [] });
      });
    return () => controller.abort();
  }, [delivery.date, delivery.method]);

  useEffect(() => {
    if (!session || !items.length) {
      setLoyaltyQuote(null);
      setLoyaltyQuoteStatus("idle");
      setLoyaltyQuoteError(null);
      return;
    }

    const controller = new AbortController();
    setLoyaltyQuote(null);
    setLoyaltyQuoteStatus("loading");
    setLoyaltyQuoteError(null);
    fetch("/api/loyalty/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: items.map((item) => ({ productId: item.productId, qty: item.qty })),
        discountCode: appliedDiscountCode,
        referralCode: appliedReferralCode,
        pointsToRedeem,
        deliveryMethod: delivery.method,
        zoneId: delivery.zoneId
      })
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) {
          if (typeof result.maxRedeemablePoints === "number") {
            setPointsToRedeem((current) => Math.min(current, result.maxRedeemablePoints));
          }
          throw new Error(result.message ?? "محاسبهٔ امتیاز انجام نشد.");
        }
        if (controller.signal.aborted) return;
        setLoyaltyQuote(result as LoyaltyQuote);
        setLoyaltyQuoteStatus("ready");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoyaltyQuoteError(error instanceof Error ? error.message : "محاسبهٔ امتیاز انجام نشد.");
          setLoyaltyQuoteStatus("error");
        }
      });
    return () => controller.abort();
  }, [session, items, appliedDiscountCode, appliedReferralCode, pointsToRedeem, delivery.method, delivery.zoneId]);

  const slotAvailabilityKey = `${delivery.date}|${delivery.method}`;
  const hasCurrentSlotAvailability = slotAvailability.key === slotAvailabilityKey;
  const availableSlots = hasCurrentSlotAvailability && slotAvailability.status === "loaded" ? slotAvailability.slots : [];

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountAmount = discount?.ok ? discount.discount : 0;
  const displayedPromoDiscount = loyaltyQuote?.promoDiscount ?? discountAmount;
  const availableAfterPromo = Math.max(0, subtotal - displayedPromoDiscount);
  const referralDiscount = referral?.ok ? referralDiscountForSubtotal(subtotal, availableAfterPromo) : 0;
  const pointsDiscount = loyaltyQuote?.pointsDiscount ?? 0;
  const selectedZone = zones.find((zone) => zone.id === delivery.zoneId);
  const shippingEstimate = delivery.method === "courier" && selectedZone
    ? selectedZone.freeDeliveryThreshold !== null && subtotal >= selectedZone.freeDeliveryThreshold ? 0 : selectedZone.baseCost
    : 0;
  const estimatedTotal = Math.max(0, subtotal - displayedPromoDiscount - referralDiscount - pointsDiscount + shippingEstimate);
  const canOrder = items.length > 0 && items.every((item) => item.price > 0);

  if (!ready) {
    return <p className="animate-pulse rounded-2xl bg-white p-10 text-center text-sm text-tart-muted">در حال آماده‌سازی سبد…</p>;
  }

  if (ready && items.length === 0) {
    return (
      <div className="rounded-3xl border border-tart-charcoal/8 bg-white p-10 text-center">
        <h2 className="text-xl font-extrabold">سبدی برای تسویه نیست.</h2>
        <p className="mt-2 text-sm text-tart-muted">اول نان انتخاب کنید.</p>
        <Link href="/products" className="mt-5 inline-block rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white">دیدن نان‌ها</Link>
      </div>
    );
  }

  if (!canOrder) {
    return (
      <div className="rounded-3xl border border-tart-gold/40 bg-tart-gold/8 p-10 text-center">
        <h2 className="text-xl font-extrabold text-tart-brown">برخی اقلام قیمت ثبت‌شده ندارند.</h2>
        <p className="mt-2 text-sm leading-7 text-tart-brown">
          اقلام «قیمت روز تماس» را از سبد حذف کنید یا سفارش را تلفنی ثبت کنید: ۰۵۱-۵۵۲۵۳۵۱۰
        </p>
        <Link href="/cart" className="mt-5 inline-block rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white">بازگشت به سبد</Link>
      </div>
    );
  }

  const stepTitles = ["اطلاعات تماس", "تحویل", "پرداخت و مرور"];
  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

  async function applyDiscount() {
    if (!discountCode.trim() || discountBusy) return;
    setDiscountBusy(true);
    try {
      const response = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: discountCode,
          itemCounts: items.map((item) => ({ productId: item.productId, qty: item.qty })),
          deliveryMethod: delivery.method,
          zoneId: delivery.zoneId
        })
      });
      const result = await response.json();
      setDiscount({
        ok: Boolean(result.ok),
        message: result.message,
        discount: result.discount ?? 0,
        typeLabel: result.typeLabel ?? ""
      });
    } catch {
      setDiscount({ ok: false, message: "اعتبارسنجی کد انجام نشد؛ دوباره تلاش کنید.", discount: 0 });
    } finally {
      setDiscountBusy(false);
    }
  }

  async function applyReferral() {
    const code = normalizeReferralCode(referralCode);
    if (!code || referralBusy) return;
    setReferralBusy(true);
    try {
      const response = await fetch("/api/referral/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          itemCounts: items.map((item) => ({ productId: item.productId, qty: item.qty })),
          phone: contact.phone
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setReferral({ ok: false, message: result.message ?? "کد معرف معتبر نیست.", discount: 0, code });
        return;
      }
      setReferralCode(result.code ?? code);
      setReferral({
        ok: true,
        message: result.message ?? "کد معرف پذیرفته شد.",
        discount: Number(result.discount ?? 0),
        code: result.code ?? code
      });
    } catch {
      setReferral({ ok: false, message: "بررسی کد معرف انجام نشد؛ دوباره تلاش کنید.", discount: 0, code });
    } finally {
      setReferralBusy(false);
    }
  }

  async function submit() {
    if (busy || !idempotencyKey) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.productId, qty: item.qty })),
          idempotencyKey,
          contact,
          delivery,
          paymentMethod,
          discountCode: discount?.ok ? discountCode : "",
          referralCode: referral?.ok ? (referral.code ?? normalizeReferralCode(referralCode)) : normalizeReferralCode(referralCode),
          pointsToRedeem,
          termsAccepted: terms
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.message ?? "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      if (paymentMethod === "online") {
        if (!result.paymentUrl) {
          setError("پیوند درگاه پرداخت دریافت نشد؛ دوباره تلاش کنید.");
          return;
        }
        clear();
        window.location.assign(result.paymentUrl);
        return;
      }
      clear();
      router.push(`/orders/${result.orderNumber}?new=1`);
      router.refresh();
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید. با ارسال دوباره، سفارش تکراری ثبت نمی‌شود.");
    } finally {
      setBusy(false);
    }
  }

  function validateStep(current: number): string | null {
    if (current === 1) {
      if (contact.name.trim().length < 2) return "نام و نام خانوادگی را وارد کنید.";
      const normalizedPhone = contact.phone
        .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
        .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .replace(/[\s-()]/g, "")
        .replace(/^\+98/, "0")
        .replace(/^0098/, "0")
        .replace(/^98(?=9)/, "0");
      if (!/^09\d{9}$/.test(normalizedPhone)) return "شمارهٔ موبایل معتبر نیست.";
    }
    if (current === 2 && delivery.method === "courier" && !delivery.zoneId) return "محدودهٔ ارسال را انتخاب کنید.";
    if (current === 2 && delivery.method === "courier" && delivery.address.trim().length < 10) {
      return "نشانی کامل تحویل را وارد کنید.";
    }
    if (current === 2 && !delivery.date) return "روز تحویل را انتخاب کنید.";
    if (current === 2 && (!hasCurrentSlotAvailability || slotAvailability.status === "loading")) return "در حال بررسی ظرفیت بازه‌های تحویل هستیم؛ کمی صبر کنید.";
    if (current === 2 && slotAvailability.status === "error") return "بررسی ظرفیت تحویل انجام نشد؛ دوباره روز را انتخاب کنید.";
    if (current === 2 && !availableSlots.some((entry) => entry.slot === delivery.slot)) return "برای این روز و روش تحویل، بازهٔ در دسترس انتخاب کنید.";
    return null;
  }

  function next() {
    const problem = validateStep(step);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((value) => Math.min(3, value + 1));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <ol className="flex gap-2 text-xs font-bold">
          {stepTitles.map((title, index) => (
            <li key={title} className={`flex-1 rounded-full px-3 py-2 text-center ${step === index + 1 ? "bg-tart-red text-white" : step > index + 1 ? "bg-tart-green/10 text-tart-green" : "bg-white text-tart-muted"}`}>
              {`${index + 1}. ${title}`}
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="rounded-2xl bg-tart-red/8 p-3 text-sm text-tart-red-dark">{error}</p>}

        {step === 1 && (
          <div className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5">
            <p className="text-xs text-tart-muted">
              {session ? "از حساب خودت وارد شده‌ای؛ اطلاعات قبلاً پر شده است." : "به‌عنوان مهمان سفارش می‌دهی؛ می‌توانی هم‌اکنون وارد شوی."}
              {!session && <Link href="/login" className="mr-2 font-bold text-tart-red-dark">ورود</Link>}
            </p>
            <label className="block">
              <span className={labelClass}>نام و نام خانوادگی</span>
              <input value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} className={inputClass} required />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>شمارهٔ موبایل</span>
                <input
                  dir="ltr"
                  value={contact.phone}
                  onChange={(event) => {
                    setContact({ ...contact, phone: event.target.value });
                    if (!session) setReferral(null);
                  }}
                  className={`${inputClass} text-left`}
                  required
                />
              </label>
              <label className="block">
                <span className={labelClass}>ایمیل (اختیاری)</span>
                <input type="email" dir="ltr" value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} className={`${inputClass} text-left`} />
              </label>
            </div>
            <button type="button" onClick={next} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">ادامه</button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`cursor-pointer rounded-2xl border p-4 ${delivery.method === "pickup" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                <input type="radio" name="delivery" checked={delivery.method === "pickup"} onChange={() => { setDelivery({ ...delivery, method: "pickup" }); if (paymentMethod === "cash_on_delivery") setPaymentMethod("card_to_card"); }} className="sr-only" />
                <strong className="block text-sm">تحویل حضوری از مجتمع</strong>
                <small className="text-xs text-tart-muted">کاشمر، بلوار سید مرتضی، انتهای میلان — هر روز ۶ تا ۲۲</small>
              </label>
              <label className={`cursor-pointer rounded-2xl border p-4 ${delivery.method === "courier" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                <input type="radio" name="delivery" checked={delivery.method === "courier"} onChange={() => setDelivery({ ...delivery, method: "courier" })} disabled={!zones.length} className="sr-only" />
                <strong className="block text-sm">ارسال با پیک در کاشمر</strong>
                <small className="text-xs text-tart-muted">{zones.length ? "محدوده و هزینهٔ ارسال را انتخاب کنید" : "محدودهٔ ارسال هنوز پیکربندی نشده است"}</small>
              </label>
            </div>
            {delivery.method === "courier" && zones.length > 0 && (
              <label className="block">
                <span className={labelClass}>محدودهٔ ارسال</span>
                <select
                  value={delivery.zoneId}
                  onChange={(event) => {
                    const zone = zones.find((item) => item.id === event.target.value);
                    setDelivery({ ...delivery, zoneId: event.target.value });
                    if (!zone?.cashOnDeliveryEnabled && paymentMethod === "cash_on_delivery") setPaymentMethod("card_to_card");
                  }}
                  className={inputClass}
                >
                  <option value="">انتخاب محدوده…</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>{zone.name} — هزینهٔ پیک: {formatToman(zone.baseCost, false)}</option>
                  ))}
                </select>
                {selectedZone && <small className="mt-1 block text-xs text-tart-muted">{selectedZone.cashOnDeliveryEnabled ? "پرداخت در محل در این محدوده فعال است." : "پرداخت در محل در این محدوده فعال نیست."}</small>}
              </label>
            )}
            {delivery.method === "courier" && (
              <>
                {savedAddresses.length > 0 && (
                  <select
                    className={inputClass}
                    value=""
                    onChange={(event) => {
                      const found = savedAddresses.find((address) => address.id === event.target.value);
                      if (found) setDelivery({ ...delivery, address: found.full_address });
                    }}
                  >
                    <option value="">استفاده از نشانی ذخیره‌شده…</option>
                    {savedAddresses.map((address) => (
                      <option key={address.id} value={address.id}>{address.title ?? "نشانی"} — {address.full_address}</option>
                    ))}
                  </select>
                )}
                <label className="block">
                  <span className={labelClass}>نشانی کامل تحویل</span>
                  <textarea rows={3} value={delivery.address} onChange={(event) => setDelivery({ ...delivery, address: event.target.value })} className={inputClass} required />
                </label>
              </>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>روز تحویل</span>
                <input
                  type="date"
                  dir="ltr"
                  min={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
                  value={delivery.date}
                  onChange={(event) => setDelivery({ ...delivery, date: event.target.value })}
                  className={`${inputClass} text-left`}
                  required
                />
              </label>
              <label className="block">
                <span className={labelClass}>بازهٔ تحویل</span>
                <select
                  value={delivery.slot}
                  onChange={(event) => setDelivery({ ...delivery, slot: event.target.value })}
                  className={inputClass}
                  disabled={!hasCurrentSlotAvailability || slotAvailability.status !== "loaded" || !availableSlots.length}
                >
                  <option value="">انتخاب بازهٔ در دسترس…</option>
                  {availableSlots.map((entry) => (
                    <option key={entry.slot} value={entry.slot}>{entry.slot} — {entry.remaining.toLocaleString("fa-IR")} جای خالی</option>
                  ))}
                </select>
                <p role="status" className="mt-1 text-xs leading-6 text-tart-muted">
                  {!delivery.date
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
            <label className="block">
              <span className={labelClass}>یادداشت (اختیاری)</span>
              <textarea rows={2} value={delivery.notes} onChange={(event) => setDelivery({ ...delivery, notes: event.target.value })} className={inputClass} placeholder="مثلاً: کمی برشته‌تر" />
            </label>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(1)} className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold">بازگشت</button>
              <button type="button" onClick={next} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">ادامه</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <h2 className="text-base font-extrabold">امتیاز وفاداری</h2>
              {session ? (
                <div className="mt-3 space-y-3">
                  <p className="text-xs leading-6 text-tart-muted">
                    به‌ازای هر {faNumber(LOYALTY_TOMAN_PER_EARNED_POINT)} تومان از مبلغ نهایی نانِ پرداخت‌شده یک امتیاز می‌گیرید (سطح نقره‌ای ۱٫۲۵ و سطح طلایی ۱٫۵ برابر)؛ هر امتیاز {faNumber(LOYALTY_TOMAN_PER_POINT)} تومان از مبلغ نان کم می‌کند.
                  </p>
                  {loyaltyQuoteStatus === "ready" && loyaltyQuote ? (
                    <>
                      <p className="rounded-xl bg-tart-cream px-4 py-3 text-sm">
                        موجودی شما: <strong className="font-nums text-tart-red-dark">{faNumber(loyaltyQuote.pointsBalance)} امتیاز</strong>
                        <span className="mr-2 text-xs text-tart-muted">حداکثر قابل‌استفاده در این سفارش: {faNumber(loyaltyQuote.maxRedeemablePoints)}</span>
                      </p>
                      <label className="flex flex-wrap items-center gap-3 text-sm font-bold">
                        <span>امتیاز برای مصرف</span>
                        <input
                          type="number"
                          min={0}
                          max={loyaltyQuote.maxRedeemablePoints}
                          step={1}
                          inputMode="numeric"
                          dir="ltr"
                          value={pointsToRedeem}
                          disabled={loyaltyQuote.maxRedeemablePoints === 0}
                          onChange={(event) => setPointsToRedeem(Math.max(0, Math.min(Number(event.target.value) || 0, loyaltyQuote.maxRedeemablePoints)))}
                          className="w-28 rounded-lg border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red disabled:opacity-50"
                        />
                        {pointsDiscount > 0 && <span className="text-xs font-normal text-tart-green">تخفیف: {formatToman(pointsDiscount, false)} تومان</span>}
                      </label>
                      {loyaltyQuote.maxRedeemablePoints === 0 && <p className="text-xs text-tart-muted">امتیاز قابل‌استفاده‌ای برای این سفارش ندارید.</p>}
                    </>
                  ) : loyaltyQuoteStatus === "loading" ? (
                    <p role="status" className="text-xs text-tart-muted">در حال بررسی موجودی و امتیاز قابل‌استفاده…</p>
                  ) : (
                    <div>
                      <p role="alert" className="text-xs text-tart-red-dark">{loyaltyQuoteError ?? "موجودی امتیاز در دسترس نیست."}</p>
                      {pointsToRedeem > 0 && <button type="button" onClick={() => setPointsToRedeem(0)} className="mt-2 text-xs font-bold text-tart-red-dark underline">ادامه بدون مصرف امتیاز</button>}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs leading-6 text-tart-muted">برای استفاده از امتیاز، <Link href="/login?next=/checkout" className="font-bold text-tart-red-dark">وارد حساب خود شوید</Link>.</p>
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <h2 className="text-base font-extrabold">روش پرداخت</h2>
              {[
                { id: "card_to_card" as const, title: "کارت‌به‌کارت", sub: "پس از ثبت سفارش، رسید انتقال را بارگذاری کنید تا مدیر آن را بررسی کند." },
                ...(delivery.method === "courier" && selectedZone?.cashOnDeliveryEnabled
                  ? [{ id: "cash_on_delivery" as const, title: "پرداخت در محل", sub: "هزینهٔ سفارش را هنگام تحویل در این محدوده پرداخت کنید." }]
                  : []),
                ...(onlinePaymentAvailable
                  ? [{ id: "online" as const, title: "پرداخت آنلاین با زرین‌پال", sub: "پس از ثبت سفارش به صفحهٔ امن پرداخت هدایت می‌شوید." }]
                  : [])
              ].map((option) => (
                <label key={option.id} className={`block cursor-pointer rounded-2xl border p-4 ${paymentMethod === option.id ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                  <input type="radio" name="payment" checked={paymentMethod === option.id} onChange={() => setPaymentMethod(option.id)} className="sr-only" />
                  <strong className="block text-sm">{option.title}</strong>
                  <small className="text-xs text-tart-muted">{option.sub}</small>
                </label>
              ))}
              {paymentMethod === "card_to_card" && (
                <div className={`rounded-2xl p-4 text-xs leading-7 ${cardPaymentDetails.cardNumber ? "bg-tart-cream" : "border border-dashed border-tart-gold/40 bg-tart-gold/8 text-tart-brown"}`}>
                  <p className="font-bold">اطلاعات کارت‌به‌کارت</p>
                  {cardPaymentDetails.cardNumber ? (
                    <div className="mt-1">
                      {cardPaymentDetails.bankName && <p>بانک: {cardPaymentDetails.bankName}</p>}
                      <p>شماره کارت: <strong dir="ltr" className="font-latin font-nums">{cardPaymentDetails.cardNumber}</strong></p>
                      {cardPaymentDetails.cardHolder && <p>به نام: {cardPaymentDetails.cardHolder}</p>}
                      <p className="mt-1 text-tart-muted">پس از ثبت سفارش، تصویر یا PDF رسید را در صفحهٔ پیگیری بارگذاری کنید.</p>
                    </div>
                  ) : (
                    <p className="mt-1">شماره کارت مقصد در تنظیمات پرداخت ثبت نشده است؛ پیش از انتقال وجه با مجتمع تماس بگیرید.</p>
                  )}
                </div>
              )}
              {!onlinePaymentAvailable && (
                <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-3 text-xs leading-6 text-tart-brown">
                  پرداخت آنلاین فعلاً فعال نیست؛ شناسهٔ پذیرندهٔ زرین‌پال در تنظیمات سرور وارد نشده است.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <h2 className="mb-3 text-base font-extrabold">مرور سفارش</h2>
              <ul className="space-y-1.5 text-sm">
                {items.map((item) => (
                  <li key={item.productId} className="flex justify-between">
                    <span>{item.name} × {item.qty.toLocaleString("fa-IR")}</span>
                    <span className="font-nums">{formatToman(item.price * item.qty, false)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-sm">
                <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><span className="font-nums">{formatToman(subtotal, false)}</span></div>
                {displayedPromoDiscount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف {discountCode}{discount?.typeLabel ? ` — ${discount.typeLabel}` : ""}</span><span className="font-nums">− {formatToman(displayedPromoDiscount, false)}</span></div>}
                {referralDiscount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف معرفی دوستان {referral?.code ? `(${referral.code})` : ""}</span><span className="font-nums">− {formatToman(referralDiscount, false)}</span></div>}
                {pointsDiscount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف امتیاز ({faNumber(pointsToRedeem)})</span><span className="font-nums">− {formatToman(pointsDiscount, false)}</span></div>}
                <div className="flex justify-between gap-3"><span className="text-tart-muted">ارسال</span><span className="text-left text-xs">{delivery.method === "pickup" ? "حضوری — بدون هزینه" : selectedZone ? `${selectedZone.name} — ${formatToman(shippingEstimate, false)}` : "محدودهٔ ارسال انتخاب نشده"}</span></div>
                <div className="flex justify-between gap-3"><span className="text-tart-muted">زمان تحویل</span><span className="text-left text-xs">{delivery.slot || "—"} · {delivery.date || "—"}</span></div>
                <div className="flex justify-between text-base font-extrabold"><span>مبلغ نهایی</span><span className="font-nums text-tart-red">{formatToman(estimatedTotal, false)}</span></div>
              </div>
              <label className="mt-3 flex items-start gap-2 text-xs leading-6">
                <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} className="mt-1 h-4 w-4" />
                شرایط ارسال و بازگشت را خوانده‌ام و می‌پذیرم؛ سفارش پس از تأیید مجتمع قطعی می‌شود.
              </label>
              <div className="mt-4 flex gap-3">
                <button type="button" onClick={() => setStep(2)} className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold">بازگشت</button>
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={busy || !terms || !idempotencyKey || (pointsToRedeem > 0 && (loyaltyQuoteStatus !== "ready" || !loyaltyQuote))}
                  className="flex-1 rounded-full bg-tart-red py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
                >
                  {busy ? "در حال ثبت…" : paymentMethod === "online" ? "ثبت و رفتن به درگاه" : "ثبت نهایی سفارش"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
          <h2 className="mb-3 text-base font-extrabold">کد تخفیف</h2>
          <div className="flex gap-2">
            <input value={discountCode} onChange={(event) => { setDiscountCode(event.target.value); setDiscount(null); }} dir="ltr" placeholder="کد تخفیف" className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm" />
            <button type="button" disabled={discountBusy} onClick={() => void applyDiscount()} className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">{discountBusy ? "بررسی…" : "اعمال"}</button>
          </div>
          {discount && (
            <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-xs leading-6 ${discount.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
              {discount.message}
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
          <h2 className="mb-3 text-base font-extrabold">کد معرف دوست</h2>
          <div className="flex gap-2">
            <input
              value={referralCode}
              onChange={(event) => {
                if (referralLocked) return;
                setReferralCode(event.target.value.toUpperCase());
                setReferral(null);
              }}
              readOnly={referralLocked}
              maxLength={30}
              dir="ltr"
              placeholder="کد معرف"
              className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left font-latin text-sm"
            />
            {!referralLocked && (
              <button
                type="button"
                disabled={referralBusy}
                onClick={() => void applyReferral()}
                className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {referralBusy ? "بررسی…" : "اعمال"}
              </button>
            )}
          </div>
          {referralLocked && (
            <p className="mt-2 text-xs leading-6 text-tart-muted">
              کد معرفی که هنگام ثبت‌نام وارد کرده‌اید این‌جا ثبت شده است.
            </p>
          )}
          {referral && (
            <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-xs leading-6 ${referral.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
              {referral.message}
            </p>
          )}
          {!referralLocked && !referral && (
            <p className="mt-2 text-xs leading-6 text-tart-muted">
              اگر دوست‌تان کد معرف دارد وارد کنید تا {formatToman(REFERRAL_DISCOUNT_TOMAN, false)} تومان از اولین سفارش کم شود.
            </p>
          )}
          {referral?.ok && referralDiscount > 0 && (
            <p className="mt-2 text-xs font-bold text-tart-green">
              تخفیف این سفارش: {formatToman(referralDiscount, false)} تومان
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 text-sm leading-8">
          <h2 className="mb-2 text-base font-extrabold">نکته‌ها</h2>
          <p>سفارش شما «پیش‌ثبت» می‌شود و پس از تأیید مجتمع قطعی است.</p>
          <p>پس از ثبت، شمارهٔ سفارش برای پیگیری به شما نشان داده می‌شود.</p>
          <p dir="ltr" className="text-xs text-tart-muted">۵۱-۵۵۲۵۳۵۱۰ · پخت با عشق</p>
        </div>
      </aside>
    </div>
  );
}
