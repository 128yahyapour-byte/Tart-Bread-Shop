"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { formatToman, faNumber } from "@/lib/money";
import type { CardPaymentDetails } from "@/lib/payment-details";
import { LOYALTY_TOMAN_PER_EARNED_POINT, LOYALTY_TOMAN_PER_POINT } from "@/lib/loyalty";
import type { CartQuotePayload } from "@/lib/cart-quote";
import { WHOLESALE_METHOD_LABELS, type WholesalePaymentMethod } from "@/lib/wholesale";
import { jalaliDisplay } from "@/components/ui/JalaliDatePicker";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

type DeliveryZone = {
  id: string;
  name: string;
  baseCost: number;
  freeDeliveryThreshold: number | null;
  cashOnDeliveryEnabled: boolean;
};

export default function CheckoutFlow({
  session,
  zones,
  onlinePaymentAvailable,
  paymentTestMode = false,
  cardPaymentDetails,
  wholesaleTerms,
  referralCode = ""
}: {
  session: { name: string; phone: string; email: string | null } | null;
  zones: DeliveryZone[];
  onlinePaymentAvailable: boolean;
  paymentTestMode?: boolean;
  cardPaymentDetails: CardPaymentDetails;
  wholesaleTerms: { paymentMethods: WholesalePaymentMethod[]; creditLimit: number; paymentDueDays: number } | null;
  /** کد معرف ثبت‌شده هنگام ثبت‌نام؛ در فرایند خرید کادر جدا ندارد و فقط روی سرور اعمال می‌شود */
  referralCode?: string;
}) {
  const router = useRouter();
  const { items, clear, ready } = useCart();
  const isSignedIn = Boolean(session);
  /* مشتری واردشده گام «اطلاعات تماس» را ندارد؛ نام و شماره از حساب او می‌آید */
  const [step, setStep] = useState(isSignedIn ? 2 : 1);
  const [contact, setContact] = useState({
    /* نام پیش‌فرض حساب («مشتری نان تارت») خالی می‌ماند تا مشتری نام واقعی را در گام تحویل بنویسد */
    name: session?.name && session.name !== "مشتری نان تارت" ? session.name : "",
    phone: session?.phone ?? "",
    email: session?.email ?? ""
  });
  const [editingContact, setEditingContact] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<
    { id: string; title: string | null; full_address: string; recipient_name?: string | null; is_default?: boolean }[]
  >([]);
  const [addressChoice, setAddressChoice] = useState("");
  const [saveAddress, setSaveAddress] = useState(true);
  const [delivery, setDelivery] = useState({
    method: "pickup" as "pickup" | "courier",
    address: "",
    zoneId: zones[0]?.id ?? "",
    slot: "",
    date: "",
    notes: ""
  });
  const [paymentMethod, setPaymentMethod] = useState<WholesalePaymentMethod>(
    wholesaleTerms
      ? wholesaleTerms.paymentMethods.find((method) => method !== "cash_on_delivery" && (method !== "online" || onlinePaymentAvailable))
        ?? wholesaleTerms.paymentMethods[0]
        ?? "card_to_card"
      : onlinePaymentAvailable ? "online" : "card_to_card"
  );
  const [discountCode, setDiscountCode] = useState("");
  const [appliedDiscountCode, setAppliedDiscountCode] = useState("");
  /* کد تخفیف یک آیتم جمع‌شده است؛ فقط با کلیک مشتری کادر درج باز می‌شود */
  const [discountOpen, setDiscountOpen] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<CartQuotePayload | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [quoteError, setQuoteError] = useState<string | null>(null);
  /* کدی که واقعاً روی سفارش نشسته (دستی یا خودکار) برای نشان دادن در ردیف جمع‌شده */
  const shownDiscountCode = appliedDiscountCode && quote?.requestedApplied
    ? appliedDiscountCode
    : (quote?.discounts?.[0]?.code ?? "");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [slotAvailability, setSlotAvailability] = useState<{
    key: string;
    status: "idle" | "loading" | "loaded" | "error";
    slots: { slot: string; remaining: number }[];
  }>({ key: "", status: "idle", slots: [] });
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [walletToUse, setWalletToUse] = useState(0);
  const isWholesaleBuyer = Boolean(wholesaleTerms);
  const [gift, setGift] = useState({
    enabled: false,
    recipientName: "",
    recipientPhone: "",
    message: ""
  });
  const itemsKey = items.map((item) => `${item.productId}:${item.qty}`).join(",");
  /* نشانی انتخاب‌شده از دفترچهٔ حساب همیشه بر متن آزاد اولویت دارد */
  const chosenSavedAddress = savedAddresses.find((address) => address.id === addressChoice);
  const deliveryAddress = chosenSavedAddress ? chosenSavedAddress.full_address : delivery.address;

  function fallbackPaymentMethod(): WholesalePaymentMethod {
    if (wholesaleTerms) {
      return wholesaleTerms.paymentMethods.find((method) => method !== "cash_on_delivery" && (method !== "online" || onlinePaymentAvailable))
        ?? wholesaleTerms.paymentMethods[0]
        ?? "card_to_card";
    }
    return onlinePaymentAvailable ? "online" : "card_to_card";
  }

  useEffect(() => {
    /* در مرورگرهای قدیمی‌تر crypto.randomUUID موجود نیست؛ شناسهٔ یکتای سازگار ساخته می‌شود */
    const key = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
          const random = (Math.random() * 16) | 0;
          const value = char === "x" ? random : (random & 0x3) | 0x8;
          return value.toString(16);
        });
    setIdempotencyKey(key);
  }, []);

  /* با رفتن به گام بعد، صفحه تا بالای فرم برمی‌گردد تا پیام خطا و گام تازه دیده شوند */
  const stepTopRef = useRef<HTMLDivElement | null>(null);
  const stepHasMounted = useRef(false);
  useEffect(() => {
    if (!stepHasMounted.current) {
      stepHasMounted.current = true;
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stepTopRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [step]);

  const signedInPhone = session?.phone ?? "";
  useEffect(() => {
    if (!signedInPhone) return;
    let active = true;
    fetch("/api/account/addresses", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => {
        if (!active || !result.ok) return;
        const addresses = (result.addresses ?? []) as { id: string; title: string | null; full_address: string; recipient_name?: string | null; is_default?: boolean }[];
        setSavedAddresses(addresses);
        /* نشانی پیش‌فرض حساب همان اول انتخاب می‌شود تا مشتری دوباره آن را وارد نکند */
        const preferred = addresses.find((address) => address.is_default) ?? addresses[0];
        if (preferred) {
          setAddressChoice(preferred.id);
          setDelivery((current) => (current.address ? current : { ...current, address: preferred.full_address }));
        }
      })
      .catch(() => null);
    return () => { active = false; };
  }, [signedInPhone]);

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
    if (!items.length) {
      setQuote(null);
      setQuoteStatus("idle");
      setQuoteError(null);
      return;
    }

    const controller = new AbortController();
    setQuote(null);
    setQuoteStatus("loading");
    setQuoteError(null);
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: items.map((item) => ({ productId: item.productId, qty: item.qty })),
        discountCode: appliedDiscountCode,
        referralCode: referralCode || undefined,
        phone: contact.phone,
        pointsToRedeem,
        walletToUse,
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
          if (typeof result.maxWalletUse === "number") {
            setWalletToUse((current) => Math.min(current, result.maxWalletUse));
          }
          throw new Error(result.message ?? "محاسبهٔ سفارش انجام نشد.");
        }
        if (controller.signal.aborted) return;
        setQuote(result as CartQuotePayload);
        setQuoteStatus("ready");
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          const raw = error instanceof Error ? error.message : "محاسبهٔ سفارش انجام نشد.";
          /* پیام فنیِ قطع‌شدن پایگاه‌داده نباید به‌جای راهنمای کاربر نشان داده شود */
          const soft = /پایگاه‌داده|متصل نیست/.test(raw)
            ? "فعلاً محاسبهٔ سفارش در دسترس نیست؛ مبلغ نهایی در گام پرداخت بررسی می‌شود."
            : raw;
          setQuoteError(soft);
          setQuoteStatus("error");
        }
      });
    return () => controller.abort();
    // محاسبه فقط با تغییر کلید اقلام (شناسه:تعداد) تکرار می‌شود تا تغییر تصویر یا متادیتا درخواست اضافه نسازد.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, appliedDiscountCode, referralCode, contact.phone, pointsToRedeem, walletToUse, delivery.method, delivery.zoneId]);

  const slotAvailabilityKey = `${delivery.date}|${delivery.method}`;
  const hasCurrentSlotAvailability = slotAvailability.key === slotAvailabilityKey;
  const availableSlots = hasCurrentSlotAvailability && slotAvailability.status === "loaded" ? slotAvailability.slots : [];

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const appliedDiscounts = quote?.discounts ?? [];
  const displayedPromoDiscount = quote?.promoDiscount ?? 0;
  const referralDiscount = quote?.referralDiscount ?? 0;
  const pointsDiscount = quote?.pointsDiscount ?? 0;
  const walletUsed = quote?.walletUsed ?? 0;
  const usableWallet = quote?.maxWalletUse ?? 0;
  const selectedZone = zones.find((zone) => zone.id === delivery.zoneId);
  const shippingEstimate = delivery.method === "courier" && selectedZone
    ? selectedZone.freeDeliveryThreshold !== null && subtotal >= selectedZone.freeDeliveryThreshold ? 0 : selectedZone.baseCost
    : 0;
  const payableBeforeWallet = Math.max(0, subtotal - displayedPromoDiscount - referralDiscount - pointsDiscount + shippingEstimate);
  const estimatedTotal = Math.max(0, payableBeforeWallet - walletUsed);
  const availableWholesaleMethods: WholesalePaymentMethod[] = wholesaleTerms?.paymentMethods ?? [
    "card_to_card",
    ...(delivery.method === "courier" && selectedZone?.cashOnDeliveryEnabled ? ["cash_on_delivery" as const] : []),
    ...(onlinePaymentAvailable ? ["online" as const] : [])
  ];
  const paymentOptions = availableWholesaleMethods
    .filter((method) => method !== "cash_on_delivery" || (delivery.method === "courier" && Boolean(selectedZone?.cashOnDeliveryEnabled)))
    .filter((method) => method !== "online" || onlinePaymentAvailable)
    .map((method) => ({
      id: method,
      title: WHOLESALE_METHOD_LABELS[method],
      sub: method === "card_to_card"
        ? "پس از ثبت سفارش، رسید انتقال را بارگذاری کنید تا مدیر آن را بررسی کند."
        : method === "bank_transfer"
          ? "پس از حواله، تصویر یا PDF رسید را برای تأیید مدیر بارگذاری کنید."
          : method === "cash_on_delivery"
            ? "هزینهٔ سفارش را هنگام تحویل در این محدوده پرداخت کنید."
            : method === "online"
              ? paymentTestMode
                ? "پس از ثبت سفارش به درگاه آزمایشی می‌روید؛ پرداخت واقعی انجام نمی‌شود."
                : "پس از ثبت سفارش به صفحهٔ امن پرداخت هدایت می‌شوید."
              : `تا سقف ${formatToman(wholesaleTerms?.creditLimit ?? 0)} و با مهلت ${faNumber(wholesaleTerms?.paymentDueDays ?? 0)} روز؛ سقف نهایی در سرور بررسی می‌شود.`
    }));
  const canOrder = items.length > 0 && items.every((item) => item.price > 0);

  if (!ready) {
    return <p className="tart-loading rounded-2xl bg-white p-10 text-center text-sm text-tart-muted">در حال آماده‌سازی سبد…</p>;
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

  const stepTitles = isSignedIn
    ? [{ id: 2, title: "تحویل" }, { id: 3, title: "پرداخت و مرور" }]
    : [{ id: 1, title: "شمارهٔ موبایل" }, { id: 2, title: "تحویل" }, { id: 3, title: "پرداخت و مرور" }];
  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

  function applyDiscount() {
    setDiscountOpen(true);
    setAppliedDiscountCode(discountCode.trim());
    setError(null);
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
          delivery: { ...delivery, address: deliveryAddress },
          paymentMethod,
          discountCode: quote?.requestedApplied ? appliedDiscountCode : "",
          referralCode: referralCode || undefined,
          pointsToRedeem,
          walletAmountToUse: walletToUse,
          termsAccepted: terms,
          ...(gift.enabled && !isWholesaleBuyer
            ? {
                gift: {
                  recipientName: gift.recipientName.trim(),
                  recipientPhone: gift.recipientPhone
                    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
                    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
                    .replace(/[\s-()]/g, "")
                    .replace(/^\+98/, "0")
                    .replace(/^0098/, "0")
                    .replace(/^98(?=9)/, "0"),
                  message: gift.message.trim()
                }
              }
            : {})
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setError(result.message ?? "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      /* نشانی تازهٔ مشتری واردشده در حسابش ذخیره می‌شود تا سفارش بعدی سریع‌تر باشد */
      if (
        isSignedIn &&
        delivery.method === "courier" &&
        deliveryAddress.trim().length >= 10 &&
        saveAddress &&
        (savedAddresses.length === 0 || addressChoice === "new")
      ) {
        await fetch("/api/account/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "نشانی تحویل",
            full_address: deliveryAddress.trim(),
            recipient_name: contact.name.trim(),
            is_default: savedAddresses.length === 0
          })
        }).catch(() => null);
      }
      if (paymentMethod === "online" && result.paymentUrl) {
        clear();
        window.location.assign(result.paymentUrl);
        return;
      }
      clear();
      /* رفتن نرم و بدون رفرش به صفحهٔ وضعیت سفارش؛ کوکی پیگیری همین لحظه تازه ثبت شده است */
      router.push(`/orders/${encodeURIComponent(result.orderNumber)}?new=1`);
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره تلاش کنید. با ارسال دوباره، سفارش تکراری ثبت نمی‌شود.");
    } finally {
      setBusy(false);
    }
  }

  /** بررسی شمارهٔ موبایل (گام ۱ مهمان و گام ۲ هر دو حالت) */
  function validatePhone(): string | null {
    const normalizedPhone = contact.phone
      .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
      .replace(/[\s-()]/g, "")
      .replace(/^\+98/, "0")
      .replace(/^0098/, "0")
      .replace(/^98(?=9)/, "0");
    if (!/^09\d{9}$/.test(normalizedPhone)) return "شمارهٔ موبایل معتبر نیست.";
    return null;
  }

  /** نام و نام خانوادگی در گام تحویل (همراه با نشانی) پرسیده می‌شود */
  function validateRecipientName(): string | null {
    if (contact.name.trim().length < 2) return "نام و نام خانوادگی را وارد کنید.";
    return null;
  }

  function validateStep(current: number): string | null {
    if (current === 1) {
      const phoneProblem = validatePhone();
      if (phoneProblem) return phoneProblem;
    }
    if (current === 2) {
      const nameProblem = validateRecipientName();
      if (nameProblem) return nameProblem;
      const phoneProblem = validatePhone();
      if (phoneProblem) return phoneProblem;
    }
    if (current === 2 && delivery.method === "courier" && !delivery.zoneId) return "محدودهٔ ارسال را انتخاب کنید.";
    if (current === 2 && delivery.method === "courier" && deliveryAddress.trim().length < 10) {
      return "نشانی کامل تحویل را وارد کنید.";
    }
    if (current === 2 && !delivery.date) return "روز تحویل را انتخاب کنید.";
    if (current === 2 && (!hasCurrentSlotAvailability || slotAvailability.status === "loading")) return "در حال بررسی ظرفیت بازه‌های تحویل هستیم؛ کمی صبر کنید.";
    if (current === 2 && slotAvailability.status === "error") return "بررسی ظرفیت تحویل انجام نشد؛ دوباره روز را انتخاب کنید.";
    if (current === 2 && !availableSlots.some((entry) => entry.slot === delivery.slot)) return "برای این روز و روش تحویل، بازهٔ در دسترس انتخاب کنید.";
    if (current === 2 && gift.enabled) {
      if (gift.recipientName.trim().length < 2) return "نام گیرندهٔ هدیه را کامل وارد کنید.";
      const normalizedGiftPhone = gift.recipientPhone
        .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
        .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
        .replace(/[\s-()]/g, "")
        .replace(/^\+98/, "0")
        .replace(/^0098/, "0")
        .replace(/^98(?=9)/, "0");
      if (!/^09\d{9}$/.test(normalizedGiftPhone)) return "شمارهٔ موبایل گیرندهٔ هدیه معتبر نیست.";
      if (gift.message.length > 120) return "پیام روی کارت هدیه حداکثر ۱۲۰ نویسه است.";
    }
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
    <div ref={stepTopRef} className="grid scroll-mt-24 gap-6 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <ol className="flex gap-2 text-[11px] font-bold sm:text-xs" aria-label="مراحل تکمیل سفارش">
          {stepTitles.map((entry, index) => {
            const active = step === entry.id;
            const done = step > entry.id;
            return (
              <li
                key={entry.id}
                aria-current={active ? "step" : undefined}
                className={`flex-1 rounded-full border px-2 py-2 text-center font-nums transition-colors duration-300 ${
                  active
                    ? "border-tart-red bg-tart-red text-white shadow-soft"
                    : done
                      ? "border-tart-green/25 bg-tart-green/10 text-tart-green"
                      : "border-tart-line bg-white text-tart-muted"
                }`}
              >
                {(index + 1).toLocaleString("fa-IR")}، {entry.title}
              </li>
            );
          })}
        </ol>
        {error && <p role="alert" className="rounded-2xl bg-tart-red/8 p-3 text-sm text-tart-red-dark">{error}</p>}

        {step === 1 && (
          <div className="tart-step-in space-y-4 rounded-2xl border border-tart-line bg-white p-5">
            <p className="text-xs leading-6 text-tart-muted">
              به‌عنوان مهمان سفارش می‌دهی؛ با ورود به حساب، شماره و نشانی‌هایت خودکار پر می‌شود و امتیاز و کیف پول هم در دسترس است.
              <Link href="/login?next=/checkout" className="mr-2 inline-flex min-h-11 items-center rounded-full px-2 font-bold text-tart-red-dark underline underline-offset-4">ورود به حساب</Link>
            </p>
            <label className="block">
              <span className={labelClass}>شمارهٔ موبایل</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                value={contact.phone}
                onChange={(event) => setContact({ ...contact, phone: event.target.value })}
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                className={`${inputClass} text-left`}
                required
              />
            </label>
            <button type="button" onClick={next} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">ادامه</button>
          </div>
        )}

        {step === 2 && (
          <div className="tart-step-in space-y-4 rounded-2xl border border-tart-line bg-white p-5">
            {isSignedIn && (
              <div className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-xs leading-6">
                    <p className="font-bold text-tart-charcoal">شمارهٔ موبایل از حساب شما</p>
                    <p className="mt-1 text-tart-ink-soft">
                      <span dir="ltr" className="font-nums">{contact.phone}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingContact((value) => !value)}
                    className="min-h-11 shrink-0 rounded-full border border-tart-charcoal/12 bg-white px-4 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                  >
                    {editingContact ? "بستن" : "ویرایش"}
                  </button>
                </div>
                {editingContact && (
                  <label className="mt-3 block">
                    <span className={labelClass}>شمارهٔ موبایل</span>
                    <input dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })} className={`${inputClass} text-left`} required />
                  </label>
                )}
                <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                  پیامک‌های این سفارش به همین شماره فرستاده می‌شود؛ برای تغییر همیشگی{" "}
                  <Link href="/account/profile" className="font-bold text-tart-red-dark underline underline-offset-4">پروفایل</Link> را ویرایش کنید.
                </p>
              </div>
            )}
            {!isWholesaleBuyer && (
              <div className="rounded-2xl border border-tart-charcoal/8 bg-tart-cream/60 p-4">
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={gift.enabled}
                    onChange={(event) => setGift({ ...gift, enabled: event.target.checked })}
                    className="mt-0 h-4 w-4 accent-[#d92626]"
                  />
                  این سفارش هدیه است
                </label>
                {gift.enabled && (
                  <div className="mt-3 space-y-3">
                    <p className="text-xs leading-6 text-tart-muted">
                      نان‌ها برای گیرنده ارسال می‌شود؛ روز و بازهٔ تحویل همین بخش، روز و بازهٔ گیرنده است و کد پیگیری هدیه با پیامک برای او فرستاده می‌شود.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className={labelClass}>نام گیرنده</span>
                        <input
                          value={gift.recipientName}
                          onChange={(event) => setGift({ ...gift, recipientName: event.target.value })}
                          maxLength={120}
                          className={inputClass}
                          required
                        />
                      </label>
                      <label className="block">
                        <span className={labelClass}>تلفن گیرنده</span>
                        <input
                          type="tel"
                          dir="ltr"
                          inputMode="tel"
                          value={gift.recipientPhone}
                          onChange={(event) => setGift({ ...gift, recipientPhone: event.target.value })}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          maxLength={20}
                          className={`${inputClass} text-left`}
                          required
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className={labelClass}>پیام روی کارت هدیه (اختیاری — حداکثر ۱۲۰ نویسه)</span>
                      <textarea
                        rows={2}
                        value={gift.message}
                        onChange={(event) => setGift({ ...gift, message: event.target.value.slice(0, 120) })}
                        maxLength={120}
                        placeholder="مثلاً: تولدت مبارک؛ نان تازهٔ تارت!"
                        className={inputClass}
                      />
                      <span className="mt-1 block text-[11px] text-tart-muted font-nums">{gift.message.length.toLocaleString("fa-IR")} از ۱۲۰ نویسه</span>
                    </label>
                  </div>
                )}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={`cursor-pointer rounded-2xl border p-4 ${delivery.method === "pickup" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                <input type="radio" name="delivery" checked={delivery.method === "pickup"} onChange={() => { setDelivery({ ...delivery, method: "pickup" }); if (paymentMethod === "cash_on_delivery") setPaymentMethod(fallbackPaymentMethod()); }} className="sr-only" />
                <strong className="block text-sm">تحویل حضوری از مجتمع</strong>
                <small className="text-xs text-tart-muted">کاشمر، بلوار سید مرتضی، انتهای میلان — هر روز ۶ تا ۲۲</small>
              </label>
              <label className={`cursor-pointer rounded-2xl border p-4 ${delivery.method === "courier" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                <input type="radio" name="delivery" checked={delivery.method === "courier"} onChange={() => setDelivery({ ...delivery, method: "courier" })} disabled={!zones.length} className="sr-only" />
                <strong className="block text-sm">ارسال با پیک در کاشمر</strong>
                <small className="text-xs text-tart-muted">{zones.length ? "محدوده و هزینهٔ ارسال را انتخاب کنید" : "محدودهٔ ارسال هنوز پیکربندی نشده است"}</small>
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>{delivery.method === "courier" ? "نام و نام خانوادگی گیرنده" : "نام و نام خانوادگی"}</span>
              <input
                value={contact.name}
                onChange={(event) => setContact({ ...contact, name: event.target.value })}
                autoComplete="name"
                maxLength={255}
                className={inputClass}
                required
              />
            </label>
            {delivery.method === "courier" && zones.length > 0 && (
              <label className="block">
                <span className={labelClass}>محدودهٔ ارسال</span>
                <select
                  value={delivery.zoneId}
                  onChange={(event) => {
                    const zone = zones.find((item) => item.id === event.target.value);
                    setDelivery({ ...delivery, zoneId: event.target.value });
                    if (!zone?.cashOnDeliveryEnabled && paymentMethod === "cash_on_delivery") setPaymentMethod(fallbackPaymentMethod());
                  }}
                  className={inputClass}
                >
                  <option value="">انتخاب محدوده…</option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>{zone.name} — هزینهٔ پیک: {formatToman(zone.baseCost, false)}</option>
                  ))}
                </select>
                {selectedZone && <small className="mt-1 block text-xs text-tart-muted">{selectedZone.cashOnDeliveryEnabled ? "پرداخت در محل در این محدوده فعال است." : "پرداخت در محل در این محدوده فعال نیست."}</small>}
                {selectedZone && selectedZone.freeDeliveryThreshold !== null && subtotal < selectedZone.freeDeliveryThreshold && (
                  <small className="mt-1 block text-xs font-bold text-tart-brown">
                    {formatToman(selectedZone.freeDeliveryThreshold - subtotal, false)} تومان دیگر تا ارسال رایگان این محدوده.
                  </small>
                )}
              </label>
            )}
            {delivery.method === "courier" && (
              <div className="space-y-3">
                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <span className={labelClass}>نشانی تحویل</span>
                    {savedAddresses.map((address) => (
                      <label
                        key={address.id}
                        className={`flex min-h-11 cursor-pointer items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${addressChoice === address.id ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}
                      >
                        <input
                          type="radio"
                          name="saved-address"
                          checked={addressChoice === address.id}
                          onChange={() => {
                            setAddressChoice(address.id);
                            setDelivery({ ...delivery, address: address.full_address });
                            if (address.recipient_name) setContact((current) => ({ ...current, name: address.recipient_name ?? current.name }));
                          }}
                          className="sr-only"
                        />
                        <span className="min-w-0">
                          <strong className="flex flex-wrap items-center gap-2 text-xs">
                            {address.title || "نشانی"}
                            {address.is_default && <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[10px] text-tart-green">پیش‌فرض</span>}
                          </strong>
                          <span className="mt-1 block text-xs leading-6 text-tart-muted">{address.full_address}</span>
                          {address.recipient_name && <span className="mt-1 block text-xs leading-6 text-tart-muted">گیرنده: {address.recipient_name}</span>}
                        </span>
                      </label>
                    ))}
                    <label
                      className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl border p-3.5 text-sm font-bold ${addressChoice === "new" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}
                    >
                      <input
                        type="radio"
                        name="saved-address"
                        checked={addressChoice === "new"}
                        onChange={() => {
                          setAddressChoice("new");
                          setDelivery({ ...delivery, address: "" });
                        }}
                        className="sr-only"
                      />
                      نشانی جدید
                    </label>
                  </div>
                )}
                {(savedAddresses.length === 0 || addressChoice === "new") && (
                  <label className="block">
                    <span className={labelClass}>نشانی کامل تحویل</span>
                    <textarea rows={3} value={delivery.address} onChange={(event) => setDelivery({ ...delivery, address: event.target.value })} className={inputClass} required />
                  </label>
                )}
                {isSignedIn && (savedAddresses.length === 0 || addressChoice === "new") && (
                  <label className="flex items-start gap-2 text-xs leading-6">
                    <input type="checkbox" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} className="mt-1 h-4 w-4" />
                    این نشانی در حسابم ذخیره شود تا سفارش بعدی سریع‌تر ثبت شود.
                  </label>
                )}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>روز تحویل</span>
                <JalaliDatePicker
                  value={delivery.date}
                  onChange={(date) => setDelivery({ ...delivery, date })}
                  min={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
                  showClosures
                  className={`${inputClass} text-left`}
                  ariaLabel="انتخاب روز تحویل"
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
            <div className="flex flex-wrap gap-3">
              {isSignedIn ? (
                <Link href="/cart" className="inline-flex min-h-11 items-center rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold">بازگشت به سبد</Link>
              ) : (
                <button type="button" onClick={() => setStep(1)} className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold">بازگشت</button>
              )}
              <button type="button" onClick={next} className="rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">ادامه</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="tart-step-in space-y-4">
            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <h2 className="text-base font-extrabold">امتیاز وفاداری</h2>
              {session ? (
                <div className="mt-3 space-y-3">
                  <p className="text-xs leading-6 text-tart-muted">
                    به‌ازای هر {faNumber(LOYALTY_TOMAN_PER_EARNED_POINT)} تومان از مبلغ نهایی نانِ پرداخت‌شده یک امتیاز می‌گیرید (سطح نقره‌ای ۱٫۲۵ و سطح طلایی ۱٫۵ برابر)؛ هر امتیاز {faNumber(LOYALTY_TOMAN_PER_POINT)} تومان از مبلغ نان کم می‌کند.
                  </p>
                  {quoteStatus === "ready" && quote ? (
                    <>
                      <p className="rounded-xl bg-tart-cream px-4 py-3 text-sm">
                        موجودی شما: <strong className="font-nums text-tart-red-dark">{faNumber(quote.pointsBalance)} امتیاز</strong>
                        <span className="mr-2 text-xs text-tart-muted">حداکثر قابل‌استفاده در این سفارش: {faNumber(quote.maxRedeemablePoints)}</span>
                      </p>
                      <label className="flex flex-wrap items-center gap-3 text-sm font-bold">
                        <span>امتیاز برای مصرف</span>
                        <input
                          type="number"
                          min={0}
                          max={quote.maxRedeemablePoints}
                          step={1}
                          inputMode="numeric"
                          dir="ltr"
                          value={pointsToRedeem}
                          disabled={quote.maxRedeemablePoints === 0}
                          onChange={(event) => setPointsToRedeem(Math.max(0, Math.min(Number(event.target.value) || 0, quote.maxRedeemablePoints)))}
                          className="w-28 rounded-lg border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red disabled:opacity-50"
                        />
                        {pointsDiscount > 0 && <span className="text-xs font-normal text-tart-green">تخفیف: {formatToman(pointsDiscount, false)} تومان</span>}
                      </label>
                      {quote.maxRedeemablePoints === 0 && <p className="text-xs text-tart-muted">امتیاز قابل‌استفاده‌ای برای این سفارش ندارید.</p>}
                      {!quote.combineWithPoints && (
                        <p className="text-xs leading-6 text-tart-brown">این کد تخفیف با امتیاز وفاداری جمع نمی‌شود؛ برای مصرف امتیاز کد تخفیف را بردارید.</p>
                      )}
                    </>
                  ) : quoteStatus === "loading" ? (
                    <p role="status" className="text-xs text-tart-muted">در حال بررسی موجودی و امتیاز قابل‌استفاده…</p>
                  ) : (
                    <div>
                      <p role="alert" className="text-xs text-tart-red-dark">{quoteError ?? "موجودی امتیاز در دسترس نیست."}</p>
                      {pointsToRedeem > 0 && <button type="button" onClick={() => setPointsToRedeem(0)} className="mt-2 text-xs font-bold text-tart-red-dark underline">ادامه بدون مصرف امتیاز</button>}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs leading-6 text-tart-muted">برای استفاده از امتیاز، <Link href="/login?next=/checkout" className="font-bold text-tart-red-dark">وارد حساب خود شوید</Link>.</p>
              )}
            </div>

            <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold">کیف پول</h2>
                {session && <Link href="/account/wallet" className="text-xs font-bold text-tart-red-dark">گردش کیف پول ←</Link>}
              </div>
              {session ? (
                quoteStatus === "ready" && quote ? (
                  <div className="mt-3 space-y-3">
                    <p className="rounded-xl bg-tart-cream px-4 py-3 text-sm">
                      موجودی شما: <strong className="font-nums text-tart-red-dark">{formatToman(quote.walletBalance, false)} تومان</strong>
                      <span className="mr-2 text-xs text-tart-muted">حداکثر قابل‌استفاده در این سفارش: {formatToman(usableWallet, false)} تومان</span>
                    </p>
                    <label className="flex flex-wrap items-center gap-3 text-sm font-bold">
                      <span>مبلغ مصرف از کیف پول</span>
                      <input
                        type="number"
                        min={0}
                        max={usableWallet}
                        step={1000}
                        inputMode="numeric"
                        dir="ltr"
                        value={walletToUse}
                        disabled={usableWallet === 0}
                        onChange={(event) => setWalletToUse(Math.max(0, Math.min(Number(event.target.value) || 0, usableWallet)))}
                        className="w-32 rounded-lg border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={usableWallet === 0}
                        onClick={() => setWalletToUse(usableWallet)}
                        className="rounded-full border border-tart-charcoal/12 px-3 py-1.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
                      >
                        استفاده از تمام موجودی
                      </button>
                      {walletUsed > 0 && <span className="text-xs font-normal text-tart-green">کسر از مبلغ: {formatToman(walletUsed, false)} تومان</span>}
                    </label>
                    {quote.maxWalletUse === 0 && <p className="text-xs text-tart-muted">برای این سفارش مبلغی برای مصرف از کیف پول باقی نمی‌ماند.</p>}
                    {quote.walletBalance === 0 && <p className="text-xs text-tart-muted">کیف پول شما خالی است؛ با بازگشت وجه، پاداش معرفی یا شارژ توسط مدیر پر می‌شود.</p>}
                    {quote.walletBalance > 0 && quote.walletBalance < payableBeforeWallet && (
                      <p className="text-xs leading-6 text-tart-brown">
                        موجودی کیف پول برای کل مبلغ این سفارش کافی نیست؛ حداکثر {formatToman(usableWallet, false)} تومان از کیف پول کسر می‌شود و بقیهٔ مبلغ با روش پرداخت انتخابی تکمیل می‌شود.
                      </p>
                    )}
                    {walletUsed > 0 && estimatedTotal > 0 && (
                      <p className="text-xs leading-6 text-tart-brown">
                        {formatToman(estimatedTotal, false)} تومان باقی‌مانده با روش پرداخت انتخابی تکمیل می‌شود.
                      </p>
                    )}
                  </div>
                ) : quoteStatus === "loading" ? (
                  <p role="status" className="mt-2 text-xs text-tart-muted">در حال بررسی موجودی کیف پول…</p>
                ) : (
                  <p role="alert" className="mt-2 text-xs text-tart-red-dark">{quoteError ?? "موجودی کیف پول در دسترس نیست."}</p>
                )
              ) : (
                <p className="mt-2 text-xs leading-6 text-tart-muted">برای استفاده از کیف پول، <Link href="/login?next=/checkout" className="font-bold text-tart-red-dark">وارد حساب خود شوید</Link>.</p>
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-tart-charcoal/6 bg-white p-5">
              <h2 className="text-base font-extrabold">روش پرداخت</h2>
              {paymentOptions.map((option) => (
                <label key={option.id} className={`block cursor-pointer rounded-2xl border p-4 ${paymentMethod === option.id ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                  <input type="radio" name="payment" checked={paymentMethod === option.id} onChange={() => setPaymentMethod(option.id)} className="sr-only" />
                  <strong className="block text-sm">{option.title}</strong>
                  <small className="text-xs text-tart-muted">{option.sub}</small>
                </label>
              ))}
              {paymentOptions.length === 0 && (
                <p role="alert" className="rounded-xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-3 text-xs leading-6 text-tart-brown">
                  برای این روش تحویل، روش پرداخت فعالی ندارید. روش تحویل را عوض کنید یا با مدیر مجتمع تماس بگیرید.
                </p>
              )}
              {["card_to_card", "bank_transfer"].includes(paymentMethod) && (
                <div className={`rounded-2xl p-4 text-xs leading-7 ${cardPaymentDetails.cardNumber ? "bg-tart-cream" : "border border-dashed border-tart-gold/40 bg-tart-gold/8 text-tart-brown"}`}>
                  <p className="font-bold">{paymentMethod === "bank_transfer" ? "اطلاعات حواله / واریز بانکی" : "اطلاعات کارت‌به‌کارت"}</p>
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
              {paymentTestMode && onlinePaymentAvailable && (
                <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-3 text-xs leading-6 text-tart-brown">
                  درگاه پرداخت در حالت آزمایشی است؛ سفارش واقعی ثبت می‌شود و پرداخت فرضی روی صفحهٔ درگاه آزمایشی انجام می‌شود.
                </p>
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
                {appliedDiscounts.length > 0 ? appliedDiscounts.map((entry) => (
                  <div key={entry.id} className="flex justify-between text-tart-green">
                    <span>تخفیف{entry.autoApplied ? " خودکار" : ""} ({entry.code})</span>
                    <span className="font-nums">− {formatToman(entry.amount, false)}</span>
                  </div>
                )) : displayedPromoDiscount > 0 && (
                  <div className="flex justify-between text-tart-green"><span>تخفیف</span><span className="font-nums">− {formatToman(displayedPromoDiscount, false)}</span></div>
                )}
                {referralDiscount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف معرفی دوستان {quote?.referral?.code ? `(${quote.referral.code})` : ""}</span><span className="font-nums">− {formatToman(referralDiscount, false)}</span></div>}
                {pointsDiscount > 0 && <div className="flex justify-between text-tart-green"><span>تخفیف امتیاز ({faNumber(pointsToRedeem)})</span><span className="font-nums">− {formatToman(pointsDiscount, false)}</span></div>}
                {walletUsed > 0 && <div className="flex justify-between text-tart-green"><span>مصرف کیف پول</span><span className="font-nums">− {formatToman(walletUsed, false)}</span></div>}
                <div className="flex justify-between gap-3"><span className="text-tart-muted">ارسال</span><span className="text-left text-xs">{delivery.method === "pickup" ? "حضوری — بدون هزینه" : selectedZone ? `${selectedZone.name} — ${formatToman(shippingEstimate, false)}` : "محدودهٔ ارسال انتخاب نشده"}</span></div>
                <div className="flex justify-between gap-3"><span className="text-tart-muted">زمان تحویل</span><span className="text-left text-xs font-nums">{delivery.slot || "—"}، {delivery.date ? jalaliDisplay(delivery.date) : "—"}</span></div>
                {delivery.method === "courier" && deliveryAddress && (
                  <div className="flex justify-between gap-3"><span className="text-tart-muted">نشانی تحویل</span><span className="max-w-[60%] text-left text-xs leading-6">{deliveryAddress}</span></div>
                )}
                {gift.enabled && !isWholesaleBuyer && (
                  <div className="flex justify-between gap-3 rounded-xl bg-tart-gold/10 p-2.5">
                    <span className="font-bold text-tart-brown">هدیه برای {gift.recipientName.trim() || "—"}</span>
                    <span className="text-left text-xs text-tart-brown">
                      {gift.message.trim() ? `«${gift.message.trim()}»، ` : ""}{gift.recipientPhone}
                    </span>
                  </div>
                )}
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
                  disabled={busy || !terms || !idempotencyKey || quoteStatus !== "ready" || !quote || pointsToRedeem > (quote?.maxRedeemablePoints ?? 0) || walletToUse > usableWallet || !paymentOptions.some((option) => option.id === paymentMethod)}
                  className="flex-1 rounded-full bg-tart-red py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
                >
                  {busy ? "در حال ثبت…" : paymentMethod === "online" ? "ثبت و رفتن به درگاه" : paymentMethod === "wholesale_credit" ? "ثبت سفارش اعتباری" : "ثبت نهایی سفارش"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-2xl border border-tart-line bg-tart-surface p-5 shadow-soft">
          <h2 className="text-base font-extrabold">خلاصهٔ سفارش</h2>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><span className="font-nums">{formatToman(subtotal, false)}</span></div>
            {displayedPromoDiscount > 0 && (
              <div className="flex justify-between text-tart-green"><span>تخفیف</span><span className="font-nums">− {formatToman(displayedPromoDiscount, false)}</span></div>
            )}
            {referralDiscount > 0 && (
              <div className="flex justify-between text-tart-green"><span>تخفیف معرفی دوستان</span><span className="font-nums">− {formatToman(referralDiscount, false)}</span></div>
            )}
            {pointsDiscount > 0 && (
              <div className="flex justify-between text-tart-green"><span>تخفیف امتیاز</span><span className="font-nums">− {formatToman(pointsDiscount, false)}</span></div>
            )}
            {walletUsed > 0 && (
              <div className="flex justify-between text-tart-green"><span>کیف پول</span><span className="font-nums">− {formatToman(walletUsed, false)}</span></div>
            )}
            <div className="flex justify-between">
              <span className="text-tart-muted">ارسال</span>
              <span className="font-nums text-xs">{delivery.method === "pickup" ? "حضوری — رایگان" : shippingEstimate > 0 ? formatToman(shippingEstimate, false) : "رایگان"}</span>
            </div>
            <div className="flex justify-between border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
              <span>مبلغ نهایی</span>
              <span className="font-nums text-tart-red">{formatToman(estimatedTotal, false)}</span>
            </div>
          </div>
          {step < 3 ? (
            <button
              type="button"
              onClick={next}
              className="motion-press mt-4 min-h-12 w-full rounded-full bg-tart-red px-5 text-sm font-bold text-white shadow-soft transition hover:bg-tart-red-dark"
            >
              ادامه
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || !terms || !idempotencyKey || quoteStatus !== "ready" || !quote || pointsToRedeem > (quote?.maxRedeemablePoints ?? 0) || walletToUse > usableWallet || !paymentOptions.some((option) => option.id === paymentMethod)}
              className="motion-press mt-4 min-h-12 w-full rounded-full bg-tart-red px-5 text-sm font-bold text-white shadow-soft transition hover:bg-tart-red-dark disabled:opacity-50"
            >
              {busy ? "در حال ثبت…" : paymentMethod === "online" ? "ثبت و رفتن به درگاه" : paymentMethod === "wholesale_credit" ? "ثبت سفارش اعتباری" : "ثبت نهایی سفارش"}
            </button>
          )}
          <p className="mt-2 text-center text-[11px] leading-6 text-tart-muted">پرداخت امن؛ سفارش پس از تأیید مجتمع قطعی می‌شود.</p>
        </div>

        <div className="rounded-2xl border border-tart-line bg-tart-surface p-4 shadow-soft">
          <button
            type="button"
            onClick={() => setDiscountOpen((open) => !open)}
            aria-expanded={discountOpen}
            aria-controls="checkout-discount-panel"
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-1 text-right"
          >
            <span className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-tart-charcoal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5 flex-none text-tart-red">
                <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
                <circle cx="7.5" cy="7.5" r="1.2" />
              </svg>
              کد تخفیف
              {shownDiscountCode && (
                <span className="truncate rounded-full bg-tart-green/10 px-2.5 py-0.5 font-latin text-[11px] font-bold text-tart-green">{shownDiscountCode}</span>
              )}
            </span>
            <span className="flex-none text-xs font-bold text-tart-red-dark">
              {discountOpen ? "بستن" : shownDiscountCode ? "تغییر کد" : "دارم، وارد می‌کنم"}
            </span>
          </button>
          {discountOpen && (
            <div id="checkout-discount-panel" className="mt-3 space-y-2">
              <div className="flex gap-2">
                <input
                  value={discountCode}
                  onChange={(event) => { setDiscountCode(event.target.value); setAppliedDiscountCode(""); }}
                  dir="ltr"
                  placeholder="کد تخفیف"
                  autoFocus
                  className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-left text-sm"
                />
                <button type="button" disabled={quoteStatus === "loading"} onClick={applyDiscount} className="rounded-xl bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">{quoteStatus === "loading" ? "بررسی…" : "اعمال"}</button>
              </div>
              {quote?.requestedMessage && (
                <p role={quote?.requestedFailed ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-xs leading-6 ${quote?.requestedFailed ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-gold/15 text-tart-brown"}`}>
                  {quote.requestedMessage}
                </p>
              )}
              {quote?.discountMessage && (
                <p role="status" className="rounded-xl bg-tart-green/10 px-3 py-2 text-xs leading-6 text-tart-green">
                  {quote.discountMessage}
                </p>
              )}
              {quoteError && (
                <p role="alert" className="rounded-xl bg-tart-red/8 px-3 py-2 text-xs leading-6 text-tart-red-dark">{quoteError}</p>
              )}
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 text-sm leading-8">
          <h2 className="mb-2 text-base font-extrabold">نکته‌ها</h2>
          <p>سفارش شما «پیش‌ثبت» می‌شود و پس از تأیید مجتمع قطعی است.</p>
          <p>پس از ثبت، شمارهٔ سفارش برای پیگیری به شما نشان داده می‌شود.</p>
          <p dir="ltr" className="text-xs text-tart-muted">۰۵۱-۵۵۲۵۳۵۱۰، پخت با عشق</p>
        </div>
      </aside>
    </div>
  );
}
