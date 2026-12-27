"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { faNumber, formatToman } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";
import type { PosPickupOrder, PosProduct, PosSale, PosState } from "@/lib/pos";

type PaymentKey = "cash" | "card" | "online";
type Notice = { type: "ok" | "err"; text: string } | null;
type ReceiptData = {
  orderNumber: string;
  createdAtLabel: string;
  customerName: string;
  customerPhone: string;
  items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discountAmount: number;
  total: number;
  paymentMethodLabel: string;
};

const paymentLabels: Record<PaymentKey, string> = { cash: "نقد", card: "کارت", online: "آنلاین" };
const salePaymentLabels: Record<string, string> = {
  cash_on_delivery: "نقد",
  card_to_card: "کارت",
  online: "آنلاین",
  bank_transfer: "حواله",
  wholesale_credit: "اعتباری"
};

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "مرجوعی"
};

function toman(value: number): string {
  return `${formatToman(value, false)} تومان`;
}

/** شناسهٔ یکتای تلاش ثبت فروش؛ در مرورگرهای قدیمی‌تر هم قالب UUID معتبر دارد */
function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function receiptText(sale: ReceiptData): string {
  const lines = [
    "نان تارت کاشمر",
    "رسید فروش حضوری",
    "------------------------",
    `شماره: ${sale.orderNumber}`,
    `تاریخ: ${sale.createdAtLabel}`,
    sale.customerName ? `مشتری: ${sale.customerName}` : "",
    "------------------------",
    ...sale.items.map((item) => `${item.name} ×${faNumber(item.quantity)} — ${formatToman(item.lineTotal, false)}`),
    "------------------------",
    `جمع: ${formatToman(sale.subtotal, false)} تومان`,
    sale.discountAmount > 0 ? `تخفیف: ${formatToman(sale.discountAmount, false)} تومان` : "",
    `قابل پرداخت: ${formatToman(sale.total, false)} تومان`,
    `پرداخت: ${sale.paymentMethodLabel}`,
    "------------------------",
    "پخت با عشق — مجتمع نان تارت"
  ];
  return lines.filter(Boolean).join("\n");
}

function saleToReceipt(sale: PosSale): ReceiptData {
  return {
    orderNumber: sale.orderNumber,
    createdAtLabel: formatJalali(new Date(sale.createdAt), true),
    customerName: sale.customerName,
    customerPhone: sale.customerPhone,
    items: sale.items,
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    total: sale.total,
    paymentMethodLabel: salePaymentLabels[sale.paymentMethod] ?? sale.paymentMethod
  };
}

export default function PosTerminal({
  initialState,
  canVoid,
  canShift,
  isSuperAdmin
}: {
  initialState: PosState;
  canVoid: boolean;
  canShift: boolean;
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const state = initialState;
  const [cart, setCart] = useState<Record<string, { qty: number; customPrice: string }>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<{ code: string; amount: number } | null>(null);
  const [manualDiscount, setManualDiscount] = useState("");
  const [manualDiscountKind, setManualDiscountKind] = useState<"fixed" | "percent">("fixed");
  const [paymentMethod, setPaymentMethod] = useState<PaymentKey>("cash");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [openingCash, setOpeningCash] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [shiftNote, setShiftNote] = useState("");
  const [voidTarget, setVoidTarget] = useState<PosSale | null>(null);
  const [voidKind, setVoidKind] = useState<"cancel" | "return">("cancel");
  const [voidReason, setVoidReason] = useState("");
  const [reopenNote, setReopenNote] = useState("");

  useEffect(() => {
    setIdempotencyKey(createIdempotencyKey());
  }, []);

  useEffect(() => {
    if (!receipt) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setReceipt(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [receipt]);

  const productMap = useMemo(() => new Map(state.products.map((product) => [product.id, product])), [state.products]);
  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, line]) => {
          const product = productMap.get(productId);
          if (!product) return null;
          const unitPrice = product.price > 0 ? product.price : Number(line.customPrice) || 0;
          return { product, qty: line.qty, customPrice: line.customPrice, unitPrice, lineTotal: unitPrice * line.qty };
        })
        .filter((line): line is NonNullable<typeof line> => Boolean(line)),
    [cart, productMap]
  );
  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);
  const manualDiscountValue = Number(manualDiscount) || 0;
  const manualDiscountAmount = appliedCode || manualDiscountValue <= 0
    ? 0
    : manualDiscountKind === "percent"
      ? Math.min(subtotal, Math.round((subtotal * Math.min(100, manualDiscountValue)) / 100))
      : Math.min(subtotal, Math.floor(manualDiscountValue));
  const discountAmount = Math.min(subtotal, appliedCode ? appliedCode.amount : manualDiscountAmount);
  const total = Math.max(subtotal - discountAmount, 0);
  const needsCustomPrice = cartLines.some((line) => line.product.price <= 0 && line.unitPrice < 1000);

  function addProduct(product: PosProduct) {
    if (!product.availableToday) return;
    if (state.openShift === null && !state.canOpenShift) return;
    setCart((current) => {
      const existing = current[product.id];
      const nextQty = (existing?.qty ?? 0) + 1;
      if (product.remaining >= 0 && nextQty > product.remaining) {
        setNotice({ type: "err", text: `موجودی «${product.name}» کافی نیست؛ ${faNumber(product.remaining)} عدد باقی مانده است.` });
        return current;
      }
      if (nextQty > product.maxQty) {
        setNotice({ type: "err", text: `حداکثر تعداد «${product.name}» ${faNumber(product.maxQty)} عدد است.` });
        return current;
      }
      setNotice(null);
      return { ...current, [product.id]: { qty: nextQty, customPrice: existing?.customPrice ?? "" } };
    });
  }

  function setQty(productId: string, qty: number) {
    setCart((current) => {
      const line = current[productId];
      if (!line) return current;
      if (qty <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      const product = productMap.get(productId);
      const max = product ? Math.min(product.maxQty, product.remaining >= 0 ? Math.max(product.remaining, 1) : 99) : 99;
      if (qty > max) {
        setNotice({ type: "err", text: `حداکثر ${faNumber(max)} عدد از این نان قابل فروش است.` });
        return current;
      }
      return { ...current, [productId]: { ...line, qty } };
    });
  }

  function setCustomPrice(productId: string, value: string) {
    setCart((current) => (current[productId] ? { ...current, [productId]: { ...current[productId], customPrice: value } } : current));
  }

  function resetCart() {
    setCart({});
    setCustomerName("");
    setCustomerPhone("");
    setNote("");
    setDiscountCode("");
    setAppliedCode(null);
    setManualDiscount("");
    setManualDiscountKind("fixed");
    setIdempotencyKey(createIdempotencyKey());
  }

  async function applyCode() {
    if (!discountCode.trim() || cartLines.length === 0) {
      setNotice({ type: "err", text: "ابتدا کد تخفیف و حداقل یک نان در سبد را وارد کنید." });
      return;
    }
    setBusy("discount");
    setNotice(null);
    try {
      const response = await fetch("/api/pos/discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: discountCode.trim(),
          subtotal,
          items: cartLines.map((line) => ({ productId: line.product.id, qty: line.qty }))
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "کد تخفیف پذیرفته نشد.");
      setAppliedCode({ code: String(result.code ?? discountCode.trim().toUpperCase()), amount: Number(result.discount) || 0 });
      setManualDiscount("");
      setNotice({ type: "ok", text: result.message ?? "کد تخفیف اعمال شد." });
    } catch (error) {
      setAppliedCode(null);
      setNotice({ type: "err", text: error instanceof Error ? error.message : "کد تخفیف پذیرفته نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function submitSale() {
    if (cartLines.length === 0) {
      setNotice({ type: "err", text: "سبد فروش خالی است؛ حداقل یک نان انتخاب کنید." });
      return;
    }
    if (state.openShift === null) {
      setNotice({ type: "err", text: "ابتدا صندوق را باز کنید." });
      return;
    }
    if (needsCustomPrice) {
      setNotice({ type: "err", text: "برای نان بدون قیمت، قیمت روز را وارد کنید." });
      return;
    }
    if (!appliedCode && manualDiscountKind === "percent" && manualDiscountValue > 100) {
      setNotice({ type: "err", text: "درصد تخفیف دستی نباید بیشتر از ۱۰۰ باشد." });
      return;
    }
    setBusy("sale");
    setNotice(null);
    try {
      const response = await fetch("/api/pos/sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cartLines.map((line) => ({
            productId: line.product.id,
            qty: line.qty,
            customPrice: line.product.price > 0 ? undefined : line.unitPrice
          })),
          paymentMethod,
          customerName,
          customerPhone,
          note,
          discountCode: appliedCode?.code ?? "",
          manualDiscount: !appliedCode ? manualDiscountAmount : 0,
          idempotencyKey: idempotencyKey || undefined
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت فروش حضوری انجام نشد.");
      const sale = result.sale;
      setReceipt({
        orderNumber: sale.orderNumber,
        createdAtLabel: sale.createdAtLabel,
        customerName: sale.customerName,
        customerPhone: sale.customerPhone,
        items: sale.items,
        subtotal: sale.subtotal,
        discountAmount: sale.discountAmount,
        total: sale.total,
        paymentMethodLabel: salePaymentLabels[sale.paymentMethod] ?? sale.paymentMethod
      });
      setNotice({ type: "ok", text: result.message ?? "فروش ثبت شد." });
      resetCart();
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت فروش حضوری انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function shiftAction(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setNotice(null);
    try {
      const response = await fetch("/api/pos/shift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "عملیات صندوق انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "انجام شد." });
      setOpeningCash("");
      setCountedCash("");
      setShiftNote("");
      setReopenNote("");
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "عملیات صندوق انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function voidSale() {
    if (!voidTarget) return;
    if (voidReason.trim().length < 2) {
      setNotice({ type: "err", text: "دلیل ابطال یا مرجوعی را بنویسید." });
      return;
    }
    setBusy("void");
    setNotice(null);
    try {
      const response = await fetch(`/api/pos/sale/${encodeURIComponent(voidTarget.id)}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: voidKind, reason: voidReason.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت ابطال یا مرجوعی انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "انجام شد." });
      setVoidTarget(null);
      setVoidReason("");
      setVoidKind("cancel");
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت ابطال یا مرجوعی انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function smsReceipt(sale: { id: string; customerPhone?: string }) {
    setBusy(`sms-${sale.id}`);
    setNotice(null);
    try {
      const response = await fetch(`/api/pos/sale/${encodeURIComponent(sale.id)}/sms`, { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ارسال پیامک انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "رسید پیامک شد." });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ارسال پیامک انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  async function handOverPickup(order: PosPickupOrder) {
    if (!window.confirm(`تحویل سفارش «${order.orderNumber}» به ${order.customerName} ثبت شود؟`)) return;
    setBusy(`pickup-${order.id}`);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered", note: "تحویل حضوری در صندوق" })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت تحویل انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "سفارش تحویل شد." });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت تحویل انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  function canVoidSale(sale: PosSale): boolean {
    if (!canVoid) return false;
    const isToday = new Date(sale.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }) === state.today;
    if (isToday && !sale.shiftClosed) return true;
    return isSuperAdmin;
  }

  const shift = state.openShift;

  return (
    <div className="pos-shell min-h-[100dvh] bg-tart-cream text-tart-charcoal">
      <header className="sticky top-0 z-30 border-b border-tart-charcoal/8 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-tart-red font-latin text-[10px] font-bold text-white">TART</span>
            <div>
              <strong className="block text-sm font-extrabold">صندوق فروش حضوری</strong>
              <span className="block text-[11px] text-tart-muted">{state.todayLabel} · {state.adminName}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {shift ? (
              <span className="rounded-full bg-tart-green/10 px-3 py-1.5 text-[11px] font-bold text-tart-green">
                شیفت باز از {new Date(shift.openedAt).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })}
              </span>
            ) : (
              <span className="rounded-full bg-tart-gold/20 px-3 py-1.5 text-[11px] font-bold text-tart-brown">صندوق بسته است</span>
            )}
            <Link href="/admin" className="rounded-full border border-tart-charcoal/12 px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red">
              پنل مدیریت
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-3 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4 sm:px-5">
        {state.error && (
          <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark print:hidden">{state.error}</p>
        )}
        {notice && (
          <p
            role="status"
            className={`rounded-2xl px-4 py-3 text-xs font-bold print:hidden ${
              notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
            }`}
          >
            {notice.text}
          </p>
        )}

        {!shift ? (
          <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-5 print:hidden">
            <h2 className="text-lg font-extrabold">باز کردن صندوق</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">موجودی اولیهٔ نقد صندوق را وارد کنید تا فروش‌های حضوری امروز ثبت شوند.</p>
            {canShift ? (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-tart-muted">موجودی اولیهٔ نقد (تومان)</span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    dir="ltr"
                    inputMode="numeric"
                    value={openingCash}
                    onChange={(event) => setOpeningCash(event.target.value)}
                    className="w-48 rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2.5 text-left font-nums"
                    placeholder="۰"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy !== null || openingCash === ""}
                  onClick={() => void shiftAction({ action: "open", openingCash: Math.max(0, Math.floor(Number(openingCash) || 0)) }, "shift-open")}
                  className="min-h-12 rounded-full bg-tart-red px-6 text-sm font-extrabold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
                >
                  {busy === "shift-open" ? "در حال باز کردن…" : "باز کردن صندوق"}
                </button>
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-tart-gold/15 px-4 py-3 text-xs font-bold text-tart-brown">برای باز کردن شیفت به مجوز «شیفت صندوق» نیاز دارید.</p>
            )}
            {state.lastClosedShift && (
              <div className="mt-5 rounded-2xl border border-tart-charcoal/8 bg-tart-cream p-4 text-xs leading-6">
                <strong className="block text-sm">آخرین شیفت بسته‌شده</strong>
                <p className="mt-1 text-tart-muted">
                  بسته‌شده {state.lastClosedShift.closedAt ? formatJalali(new Date(state.lastClosedShift.closedAt), true) : "—"} ·
                  {" "}فروش {faNumber(state.lastClosedShift.salesCount)} · دریافت نقد {toman(state.lastClosedShift.cashSales)} ·
                  {" "}شمارش‌شده {state.lastClosedShift.countedCash === null ? "—" : toman(state.lastClosedShift.countedCash)} ·
                  {" "}اختلاف {state.lastClosedShift.difference === null ? "—" : toman(state.lastClosedShift.difference)}
                </p>
                {isSuperAdmin && state.canReopen && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <input
                      value={reopenNote}
                      onChange={(event) => setReopenNote(event.target.value)}
                      placeholder="دلیل بازگشایی شیفت"
                      className="min-w-48 flex-1 rounded-xl border border-tart-charcoal/12 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy !== null || reopenNote.trim().length < 2}
                      onClick={() => void shiftAction({ action: "reopen", shiftId: state.lastClosedShift?.id, note: reopenNote.trim() }, "shift-reopen")}
                      className="min-h-10 rounded-full border border-tart-charcoal/15 bg-white px-4 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-50"
                    >
                      بازگشایی شیفت
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : !shift.closedAt ? (
          <>
            <div className="grid gap-4 lg:grid-cols-[1fr_400px] print:hidden">
              <section aria-label="نان‌های امروز" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-tart-charcoal px-4 py-3 text-white">
                  <p className="text-xs text-white/70">با لمس هر نان به سبد اضافه می‌شود.</p>
                  <p className="text-xs font-bold">
                    فروش شیفت: {faNumber(shift.salesCount)} · {toman(shift.totalSales)}
                  </p>
                </div>
                {state.products.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/60 px-4 py-10 text-center text-sm text-tart-muted">
                    محصول فعالی برای فروش حضوری وجود ندارد.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    {state.products.map((product) => {
                      const disabled = !product.availableToday || product.remaining === 0;
                      const inCart = cart[product.id]?.qty ?? 0;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => addProduct(product)}
                          className={`relative flex min-h-32 flex-col justify-between rounded-2xl border p-3 text-right transition active:scale-[0.98] ${
                            disabled
                              ? "cursor-not-allowed border-tart-charcoal/8 bg-tart-charcoal/5 opacity-60"
                              : inCart > 0
                                ? "border-tart-red bg-tart-red/5 shadow-[0_6px_20px_rgba(217,38,38,.12)]"
                                : "border-tart-charcoal/10 bg-white hover:border-tart-red/40"
                          }`}
                        >
                          <span className="text-sm font-extrabold leading-6">{product.name}</span>
                          <span className="mt-2 block text-xs font-bold text-tart-red-dark">
                            {product.price > 0 ? toman(product.price) : "قیمت روز"}
                          </span>
                          <span className="mt-1 block text-[10px] text-tart-muted">
                            {!product.availableToday
                              ? "امروز پخت نمی‌شود"
                              : product.remaining < 0
                                ? "نامحدود"
                                : `باقی‌مانده: ${faNumber(product.remaining)}`}
                          </span>
                          {inCart > 0 && (
                            <span className="absolute left-2 top-2 grid h-6 min-w-6 place-items-center rounded-full bg-tart-red px-1.5 text-[11px] font-extrabold text-white">
                              {faNumber(inCart)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {state.pickupOrders.length > 0 && (
                  <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-4">
                    <h2 className="text-sm font-extrabold">سفارش‌های حضوری آمادهٔ امروز</h2>
                    <p className="mt-1 text-[11px] text-tart-muted">سفارش‌های آنلاین/تلفنی با تحویل حضوری؛ پس از دادن نان، «تحویل شد» را بزنید.</p>
                    <div className="mt-3 space-y-2">
                      {state.pickupOrders.map((order) => (
                        <div key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-3">
                          <div className="min-w-0">
                            <strong dir="ltr" className="font-latin text-xs font-extrabold">{order.orderNumber}</strong>
                            <p className="text-xs text-tart-charcoal">{order.customerName} · {order.slot ?? "بدون بازه"}</p>
                            <p className="text-[11px] text-tart-muted">
                              {order.statusLabel} · {salePaymentLabels[order.paymentMethod] ?? order.paymentMethod}
                              {order.paymentStatus === "paid" ? " (پرداخت‌شده)" : " (پرداخت‌نشده)"} · {toman(order.total)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/admin/orders?q=${encodeURIComponent(order.orderNumber)}`}
                              className="rounded-full border border-tart-charcoal/12 px-3 py-2 text-[11px] font-bold text-tart-charcoal"
                            >
                              جزئیات
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handOverPickup(order)}
                              disabled={busy !== null}
                              className="min-h-11 rounded-full bg-tart-green px-4 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                            >
                              {busy === `pickup-${order.id}` ? "در حال ثبت…" : "تحویل شد"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </section>

              <aside aria-label="سبد فروش" className="space-y-3">
                <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold">سبد فروش</h2>
                    {cartLines.length > 0 && (
                      <button type="button" onClick={resetCart} className="text-[11px] font-bold text-tart-red-dark">
                        پاک کردن سبد
                      </button>
                    )}
                  </div>
                  {cartLines.length === 0 ? (
                    <p className="mt-3 rounded-xl border border-dashed border-tart-charcoal/15 px-3 py-6 text-center text-xs text-tart-muted">
                      هنوز نانی انتخاب نشده است.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {cartLines.map((line) => (
                        <li key={line.product.id} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold">{line.product.name}</span>
                            <span className="whitespace-nowrap text-xs font-extrabold">{toman(line.lineTotal)}</span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQty(line.product.id, line.qty - 1)}
                                aria-label={`کم کردن ${line.product.name}`}
                                className="grid h-9 w-9 place-items-center rounded-full border border-tart-charcoal/12 bg-white text-sm font-bold"
                              >
                                −
                              </button>
                              <span className="w-8 text-center font-nums text-sm font-bold">{faNumber(line.qty)}</span>
                              <button
                                type="button"
                                onClick={() => setQty(line.product.id, line.qty + 1)}
                                aria-label={`افزودن ${line.product.name}`}
                                className="grid h-9 w-9 place-items-center rounded-full border border-tart-charcoal/12 bg-white text-sm font-bold"
                              >
                                +
                              </button>
                            </div>
                            {line.product.price <= 0 && (
                              <input
                                type="number"
                                min={1000}
                                step={1000}
                                dir="ltr"
                                value={line.customPrice}
                                onChange={(event) => setCustomPrice(line.product.id, event.target.value)}
                                placeholder="قیمت روز"
                                aria-label={`قیمت روز ${line.product.name}`}
                                className="w-28 rounded-lg border border-tart-charcoal/12 bg-white px-2 py-1.5 text-left font-nums text-xs"
                              />
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-xs">
                    <div className="flex justify-between"><span className="text-tart-muted">جمع</span><span>{toman(subtotal)}</span></div>
                    <div className="flex justify-between"><span className="text-tart-muted">تخفیف</span><span>{toman(discountAmount)}</span></div>
                    <div className="flex justify-between text-base font-extrabold"><span>قابل پرداخت</span><span>{toman(total)}</span></div>
                  </div>

                  <div className="mt-3 space-y-2 border-t border-tart-charcoal/8 pt-3">
                    <div className="flex gap-2">
                      <input
                        value={discountCode}
                        onChange={(event) => setDiscountCode(event.target.value.toUpperCase())}
                        placeholder="کد تخفیف"
                        dir="ltr"
                        className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void applyCode()}
                        disabled={busy !== null || !discountCode.trim()}
                        className="min-h-10 rounded-full bg-tart-charcoal px-4 text-xs font-bold text-white transition hover:bg-tart-red disabled:opacity-50"
                      >
                        {busy === "discount" ? "…" : "اعمال کد"}
                      </button>
                    </div>
                    {appliedCode && (
                      <p className="flex items-center justify-between rounded-lg bg-tart-green/10 px-2.5 py-1.5 text-[11px] font-bold text-tart-green">
                        کد «{appliedCode.code}» اعمال شد
                        <button type="button" onClick={() => { setAppliedCode(null); setDiscountCode(""); }} className="text-tart-red-dark">حذف</button>
                      </p>
                    )}
                    {state.canDiscount && !appliedCode && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-tart-muted">تخفیف دستی</span>
                          <div className="flex rounded-full border border-tart-charcoal/10 bg-tart-cream p-0.5">
                            <button
                              type="button"
                              aria-pressed={manualDiscountKind === "fixed"}
                              onClick={() => { setManualDiscountKind("fixed"); setManualDiscount(""); }}
                              className={`min-h-8 rounded-full px-2.5 text-[10px] font-bold transition ${manualDiscountKind === "fixed" ? "bg-tart-charcoal text-white" : "text-tart-muted"}`}
                            >
                              مبلغ (تومان)
                            </button>
                            <button
                              type="button"
                              aria-pressed={manualDiscountKind === "percent"}
                              onClick={() => { setManualDiscountKind("percent"); setManualDiscount(""); }}
                              className={`min-h-8 rounded-full px-2.5 text-[10px] font-bold transition ${manualDiscountKind === "percent" ? "bg-tart-charcoal text-white" : "text-tart-muted"}`}
                            >
                              درصد
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={manualDiscountKind === "percent" ? 100 : undefined}
                            step={manualDiscountKind === "percent" ? 1 : 1000}
                            dir="ltr"
                            inputMode="numeric"
                            value={manualDiscount}
                            onChange={(event) => setManualDiscount(event.target.value)}
                            className="min-w-0 flex-1 rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums text-xs"
                            placeholder={manualDiscountKind === "percent" ? "مثلاً ۱۰" : "۰"}
                            aria-label={manualDiscountKind === "percent" ? "درصد تخفیف دستی" : "مبلغ تخفیف دستی به تومان"}
                          />
                          {manualDiscountKind === "percent" && (
                            <div className="flex gap-1">
                              {[5, 10, 15].map((percent) => (
                                <button
                                  key={percent}
                                  type="button"
                                  onClick={() => setManualDiscount(String(percent))}
                                  className="min-h-9 rounded-full border border-tart-charcoal/12 bg-white px-2.5 text-[10px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                                >
                                  {faNumber(percent)}٪
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {manualDiscountAmount > 0 && (
                          <p className="text-[10px] text-tart-green">تخفیف دستی: {toman(manualDiscountAmount)}</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <input
                      value={customerName}
                      onChange={(event) => setCustomerName(event.target.value)}
                      placeholder="نام مشتری (اختیاری)"
                      className="rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-xs"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      dir="ltr"
                      value={customerPhone}
                      onChange={(event) => setCustomerPhone(event.target.value)}
                      placeholder="۰۹۱۲… (اختیاری)"
                      className="rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums text-xs"
                    />
                  </div>
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="یادداشت فروش (اختیاری)"
                    className="mt-2 w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-xs"
                  />

                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] font-bold text-tart-muted">روش پرداخت</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(Object.keys(paymentLabels) as PaymentKey[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPaymentMethod(key)}
                          disabled={key === "online" && !state.onlineAvailable}
                          className={`min-h-11 rounded-xl px-2 text-xs font-extrabold transition ${
                            paymentMethod === key ? "bg-tart-red text-white" : "border border-tart-charcoal/12 bg-white text-tart-charcoal"
                          } disabled:opacity-40`}
                        >
                          {paymentLabels[key]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void submitSale()}
                    disabled={busy !== null || cartLines.length === 0 || needsCustomPrice}
                    className="mt-4 min-h-14 w-full rounded-2xl bg-tart-green text-base font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy === "sale" ? "در حال ثبت فروش…" : `ثبت فروش ${toman(total)}`}
                  </button>
                </section>

                <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold">بستن شیفت</h2>
                    <span className="text-[11px] text-tart-muted">نقد موردانتظار: {toman(shift.cashExpected)}</span>
                  </div>
                  {canShift ? (
                    <div className="mt-3 space-y-2">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-tart-muted">نقد شمارش‌شده (تومان)</span>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          dir="ltr"
                          inputMode="numeric"
                          value={countedCash}
                          onChange={(event) => setCountedCash(event.target.value)}
                          className="w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums text-sm"
                          placeholder="۰"
                        />
                      </label>
                      <input
                        value={shiftNote}
                        onChange={(event) => setShiftNote(event.target.value)}
                        placeholder="یادداشت بستن شیفت (اختیاری)"
                        className="w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy !== null || countedCash === ""}
                        onClick={() => {
                          if (!window.confirm("بستن صندوق تا پایان شیفت؟ پس از آن فروش جدیدی ثبت نمی‌شود.")) return;
                          void shiftAction(
                            { action: "close", countedCash: Math.max(0, Math.floor(Number(countedCash) || 0)), note: shiftNote },
                            "shift-close"
                          );
                        }}
                        className="min-h-11 w-full rounded-full border border-tart-red/30 bg-white px-4 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/5 disabled:opacity-50"
                      >
                        {busy === "shift-close" ? "در حال بستن…" : "بستن صندوق"}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-tart-muted">برای بستن شیفت به مجوز «شیفت صندوق» نیاز دارید.</p>
                  )}
                </section>
              </aside>
            </div>

            <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 print:hidden">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold">فروش‌های امروز صندوق</h2>
                <span className="text-[11px] text-tart-muted">{faNumber(state.todaySales.length)} فروش</span>
              </div>
              {state.todaySales.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-tart-charcoal/15 px-3 py-8 text-center text-xs text-tart-muted">
                  هنوز فروش حضوری ثبت نشده است.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {state.todaySales.map((sale) => {
                    const voided = ["cancelled", "returned"].includes(sale.status);
                    return (
                      <li key={sale.id} className={`rounded-xl border p-3 ${voided ? "border-tart-red/20 bg-tart-red/5" : "border-tart-charcoal/8 bg-tart-cream/50"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <strong dir="ltr" className="font-latin text-xs font-extrabold">{sale.orderNumber}</strong>
                            <span className="mr-2 text-[11px] text-tart-muted">
                              {new Date(sale.createdAt).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })} ·
                              {" "}{salePaymentLabels[sale.paymentMethod] ?? sale.paymentMethod} ·
                              {" "}{toman(sale.total)}
                              {sale.customerName ? ` · ${sale.customerName}` : ""}
                            </span>
                            <p className="mt-1 text-[11px] text-tart-muted">
                              {sale.items.map((item) => `${item.name} ×${faNumber(item.quantity)}`).join("، ") || "بدون قلم"}
                            </p>
                            {sale.voidReason && (
                              <p className="mt-1 text-[11px] font-bold text-tart-red-dark">
                                {statusLabels[sale.status] ?? sale.status}: {sale.voidReason}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReceipt(saleToReceipt(sale))}
                              className="min-h-10 rounded-full border border-tart-charcoal/12 bg-white px-3 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
                            >
                              رسید
                            </button>
                            {state.smsReady && sale.customerPhone && !voided && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void smsReceipt({ id: sale.id, customerPhone: sale.customerPhone })}
                                className="min-h-10 rounded-full border border-tart-charcoal/12 bg-white px-3 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-50"
                              >
                                {busy === `sms-${sale.id}` ? "…" : "پیامک رسید"}
                              </button>
                            )}
                            {!voided && canVoidSale(sale) && (
                              <button
                                type="button"
                                onClick={() => { setVoidTarget(sale); setVoidKind("cancel"); setVoidReason(""); }}
                                className="min-h-10 rounded-full border border-tart-red/25 bg-white px-3 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/5"
                              >
                                ابطال / مرجوعی
                              </button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </main>

      {receipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="رسید فروش حضوری"
          className="fixed inset-0 z-50 grid place-items-center bg-tart-charcoal/45 p-4 print:static print:block print:bg-transparent print:p-0"
          onClick={(event) => {
            if (event.target === event.currentTarget) setReceipt(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_16px_48px_rgba(26,26,26,.2)] print:max-w-none print:border-0 print:shadow-none">
            <div className="pos-receipt-print">
              <div className="text-center">
                <strong className="block text-base font-extrabold">نان تارت کاشمر</strong>
                <span className="text-[11px] text-tart-muted">رسید فروش حضوری</span>
              </div>
              <div className="mt-3 space-y-1 border-y border-dashed border-tart-charcoal/25 py-2 text-[11px]">
                <p className="flex justify-between"><span>شماره</span><span dir="ltr" className="font-latin font-bold">{receipt.orderNumber}</span></p>
                <p className="flex justify-between"><span>تاریخ</span><span>{receipt.createdAtLabel}</span></p>
                {receipt.customerName && <p className="flex justify-between"><span>مشتری</span><span>{receipt.customerName}</span></p>}
              </div>
              <ul className="space-y-1 border-b border-dashed border-tart-charcoal/25 py-2 text-xs">
                {receipt.items.map((item, index) => (
                  <li key={index} className="flex justify-between gap-2">
                    <span>{item.name} ×{faNumber(item.quantity)}</span>
                    <span className="font-nums">{formatToman(item.lineTotal, false)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 py-2 text-xs">
                <p className="flex justify-between"><span>جمع</span><span>{toman(receipt.subtotal)}</span></p>
                {receipt.discountAmount > 0 && (
                  <p className="flex justify-between"><span>تخفیف</span><span>{toman(receipt.discountAmount)}</span></p>
                )}
                <p className="flex justify-between text-sm font-extrabold"><span>قابل پرداخت</span><span>{toman(receipt.total)}</span></p>
                <p className="flex justify-between"><span>پرداخت</span><span>{receipt.paymentMethodLabel}</span></p>
              </div>
              <p className="text-center text-[10px] text-tart-muted">پخت با عشق — مجتمع نان تارت</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-12 rounded-full bg-tart-charcoal px-4 text-xs font-extrabold text-white transition hover:bg-tart-red"
              >
                چاپ رسید
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="min-h-12 rounded-full border border-tart-charcoal/12 bg-white px-4 text-xs font-bold text-tart-charcoal"
              >
                بستن
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] leading-5 text-tart-muted print:hidden">
              برای چاپ روی کاغذ ۸۰ میلی‌متری همین رسید از پنجرهٔ چاپ استفاده می‌شود.
            </p>
          </div>
        </div>
      )}

      {voidTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ابطال یا مرجوعی فروش"
          className="fixed inset-0 z-50 grid place-items-center bg-tart-charcoal/45 p-4 print:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setVoidTarget(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_16px_48px_rgba(26,26,26,.2)]">
            <h2 className="text-base font-extrabold">ابطال یا مرجوعی فروش {voidTarget.orderNumber}</h2>
            <p className="mt-1 text-[11px] leading-5 text-tart-muted">
              ابطال برای فروشی که ثبت نشده بود و مرجوعی برای پس‌گرفتن نان؛ موجودی نان‌ها به روز برمی‌گردد.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["cancel", "return"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setVoidKind(kind)}
                  className={`min-h-11 rounded-xl text-xs font-extrabold transition ${
                    voidKind === kind ? "bg-tart-red text-white" : "border border-tart-charcoal/12 bg-white text-tart-charcoal"
                  }`}
                >
                  {kind === "cancel" ? "ابطال فروش" : "مرجوعی"}
                </button>
              ))}
            </div>
            <textarea
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              rows={3}
              placeholder="دلیل را بنویسید (مثلاً اشتباه در ثبت یا انصراف مشتری)"
              className="mt-3 w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-xs"
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void voidSale()}
                className="min-h-12 rounded-full bg-tart-red px-4 text-xs font-extrabold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
              >
                {busy === "void" ? "در حال ثبت…" : "تأیید و ثبت"}
              </button>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="min-h-12 rounded-full border border-tart-charcoal/12 bg-white px-4 text-xs font-bold text-tart-charcoal"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
