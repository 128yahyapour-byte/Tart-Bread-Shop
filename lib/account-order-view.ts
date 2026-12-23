/**
 * برچسب‌ها و کمک‌تابع‌های مشترک سفارش‌های مشتری در حساب کاربری.
 * فهرست سفارش‌ها، داشبورد حساب و صفحهٔ جزئیات سفارش همه از همین یک جا
 * وضعیت‌ها، چیپ پرداخت، رسید کارت‌به‌کارت و روند وضعیت را می‌گیرند تا
 * متن‌های فارسی در همه‌جا یکی باشد.
 */

export const CUSTOMER_ORDER_STATUS_LABELS: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حواله / واریز بانکی",
  wholesale_credit: "اعتباری عمده",
  online: "پرداخت آنلاین",
  cash_on_delivery: "پرداخت در محل"
};

export function paymentMethodLabel(method: string | null | undefined): string {
  return (method && PAYMENT_METHOD_LABELS[method]) || "روش پرداخت نامشخص";
}

export type OrderChip = { label: string; className: string };

/** چیپ وضعیت سفارش برای صفحهٔ جزئیات سفارش */
export function orderStatusChip(status: string): OrderChip {
  const label = CUSTOMER_ORDER_STATUS_LABELS[status] ?? status;
  if (status === "cancelled" || status === "returned") {
    return { label, className: "bg-tart-red/10 text-tart-red-dark" };
  }
  if (status === "delivered") {
    return { label, className: "bg-tart-green/10 text-tart-green" };
  }
  return { label, className: "bg-tart-gold/15 text-tart-brown" };
}

/**
 * چیپ وضعیت پرداخت برای هر ردیف فهرست سفارش‌ها:
 * «پرداخت‌شده»، «در انتظار رسید» (کارت‌به‌کارت/حواله) و «در محل» (پرداخت در محل)
 * و برای حالت‌های دیگر پیام فارسی روشن.
 */
export function orderPaymentChip(order: {
  payment_status?: string | null;
  payment_method?: string | null;
  receipt_status?: string | null;
}): OrderChip {
  const status = String(order.payment_status ?? "");
  const method = String(order.payment_method ?? "");
  const receipt = String(order.receipt_status ?? "");

  if (status === "paid") {
    return { label: "پرداخت‌شده", className: "bg-tart-green/10 text-tart-green" };
  }
  if (status === "refunded") {
    return { label: "بازپرداخت‌شده", className: "bg-tart-charcoal/6 text-tart-muted" };
  }
  if (status === "partially_refunded") {
    return { label: "بازپرداخت جزئی", className: "bg-tart-charcoal/6 text-tart-muted" };
  }
  if (status === "failed") {
    return { label: "پرداخت ناموفق", className: "bg-tart-red/10 text-tart-red-dark" };
  }
  if (method === "cash_on_delivery") {
    return { label: "در محل", className: "bg-tart-gold/15 text-tart-brown" };
  }
  if (method === "card_to_card" || method === "bank_transfer") {
    if (receipt === "rejected") {
      return { label: "رسید ردشده", className: "bg-tart-red/10 text-tart-red-dark" };
    }
    return { label: "در انتظار رسید", className: "bg-tart-gold/15 text-tart-brown" };
  }
  if (method === "wholesale_credit") {
    return { label: "اعتباری عمده", className: "bg-tart-gold/15 text-tart-brown" };
  }
  return { label: "در انتظار پرداخت", className: "bg-tart-charcoal/6 text-tart-muted" };
}

/** وضعیت رسید کارت‌به‌کارت/حواله در صفحهٔ جزئیات سفارش */
export function orderReceiptChip(order: {
  payment_status?: string | null;
  receipt_status?: string | null;
}): OrderChip {
  if (order.payment_status === "paid" || order.receipt_status === "approved") {
    return { label: "رسید تأییدشده", className: "bg-tart-green/10 text-tart-green" };
  }
  if (order.receipt_status === "pending") {
    return { label: "رسید در انتظار بررسی", className: "bg-tart-gold/15 text-tart-brown" };
  }
  if (order.receipt_status === "rejected") {
    return { label: "رسید ردشده", className: "bg-tart-red/10 text-tart-red-dark" };
  }
  return { label: "بدون رسید", className: "bg-tart-charcoal/6 text-tart-muted" };
}

export type OrderHistoryEvent = {
  to_status: string;
  note: string | null;
  created_at: string;
};

const RESCHEDULE_NOTE = "تغییر زمان تحویل توسط مشتری";

/**
 * روند وضعیت سفارش برای نمایش: رویدادهای تکراریِ بی‌توضیح یکسان یکی می‌شوند
 * ولی تغییر زمان تحویل و یادداشت‌های تازه می‌مانند و اگر تاریخچه با «جدید»
 * شروع نشود، «سفارش ثبت شد» از زمان ثبت سفارش جلوتر می‌آید (همان مسیر صفحهٔ
 * پیگیری عمومی).
 */
export function buildOrderHistory(history: OrderHistoryEvent[], createdAt: string): OrderHistoryEvent[] {
  const events = history.reduce<OrderHistoryEvent[]>((list, event) => {
    const last = list[list.length - 1];
    if (
      !last ||
      last.to_status !== event.to_status ||
      event.note === RESCHEDULE_NOTE ||
      (event.note && event.note !== last.note)
    ) {
      list.push(event);
    }
    return list;
  }, []);
  if (!events.length || events[0].to_status !== "new") {
    events.unshift({ to_status: "new", note: "سفارش ثبت شد", created_at: createdAt });
  }
  return events;
}
