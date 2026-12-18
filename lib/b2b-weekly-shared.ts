import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";

/**
 * داده‌ها و متن‌های مشترک سفارش هفتگی خریداران عمده (B2B) — بدون وابستگی سرور
 * تا هم صفحه‌های سرور و هم بخش‌های کلاینت بتوانند از آن استفاده کنند.
 */

export const B2B_APPROVED_REQUEST_STATUSES = ["accepted", "preparing", "ready", "shipped", "delivered"] as const;

export type B2BWeeklyOrderStatus = "active" | "paused" | "cancelled";
export const B2B_WEEKLY_STATUS_LABELS: Record<B2BWeeklyOrderStatus, string> = {
  active: "فعال",
  paused: "موقتاً متوقف",
  cancelled: "لغوشده"
};

export type B2BWeeklyDraftStatus = "pending" | "confirmed" | "rejected" | "expired" | "cancelled";
export const B2B_WEEKLY_DRAFT_STATUS_LABELS: Record<B2BWeeklyDraftStatus, string> = {
  pending: "در انتظار تأیید",
  confirmed: "تأییدشده",
  rejected: "ردشده",
  expired: "منقضی‌شده",
  cancelled: "لغوشده"
};

export const B2B_WEEKLY_DRAFT_STATUS_CLASSES: Record<B2BWeeklyDraftStatus, string> = {
  pending: "bg-tart-gold/15 text-tart-brown",
  confirmed: "bg-tart-green/10 text-tart-green",
  rejected: "bg-tart-red/10 text-tart-red-dark",
  expired: "bg-tart-charcoal/8 text-tart-muted",
  cancelled: "bg-tart-charcoal/8 text-tart-muted"
};

export interface ApprovedB2BBuyer {
  businessName: string;
  contactName: string;
  phone: string;
}

export interface B2BWeeklyOrderItem {
  id?: string;
  productName: string;
  bread: string;
  qty: number;
  wholesalePrice: number;
}

export interface B2BWeeklyOrderData {
  id: string;
  businessName: string;
  phone: string;
  bakerySlug: string;
  bakeryName: string;
  status: B2BWeeklyOrderStatus;
  deliveryMethod: "pickup" | "courier";
  deliveryTimeSlot: string;
  deliveryAddress: string | null;
  weekdays: number[];
  items: B2BWeeklyOrderItem[];
  createdAt: string;
}

export interface B2BWeeklyDraftItem {
  name: string;
  bread: string;
  qty: number;
  wholesalePrice: number;
}

export interface B2BWeeklyDraftData {
  id: string;
  weeklyOrderId: string;
  deliveryDate: string;
  weekday: number;
  status: B2BWeeklyDraftStatus;
  items: B2BWeeklyDraftItem[];
  total: number;
  expiresAt: string;
  reminderSentAt: string | null;
  confirmedAt: string | null;
  rejectedAt: string | null;
}

export interface B2BWeeklyBakeryProduct {
  bread: string;
  name: string;
  wholesalePrice: number;
  stock: number;
  wholesaleCapacity: number;
}

export interface B2BWeeklyBakeryOption {
  slug: string;
  name: string;
  products: B2BWeeklyBakeryProduct[];
}

export function parseB2BWeeklyDraftItems(value: unknown): B2BWeeklyDraftItem[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = null;
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const qty = Number(row.qty);
    if (!name || !Number.isFinite(qty) || qty <= 0) return [];
    return [{
      name,
      bread: typeof row.bread === "string" ? row.bread : "other",
      qty: Math.floor(qty),
      wholesalePrice: Number(row.wholesalePrice) || 0
    }];
  });
}

export function b2bWeeklyDraftTotal(items: B2BWeeklyDraftItem[]): number {
  return items.reduce((sum, item) => sum + item.wholesalePrice * item.qty, 0);
}

/** وضعیت نمایشی پیش‌نویس: اگر مهلت تمام شده باشد، «منقضی» نشان داده می‌شود */
export function effectiveB2BWeeklyDraftStatus(
  status: B2BWeeklyDraftStatus,
  expiresAt: string,
  now = Date.now()
): B2BWeeklyDraftStatus {
  if (status !== "pending") return status;
  const deadline = new Date(expiresAt).getTime();
  if (!Number.isNaN(deadline) && deadline <= now) return "expired";
  return "pending";
}

export function b2bWeeklyDateLabel(date: string): string {
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

export function b2bWeeklyDeadlineLabel(expiresAt: string): string {
  return formatJalali(expiresAt, true);
}

export function b2bWeeklyReminderMessage(input: {
  businessName: string;
  bakeryName: string;
  deliveryDate: string;
  deliverySlot: string;
  siteUrl: string;
}): string {
  const label = b2bWeeklyDateLabel(input.deliveryDate);
  const siteUrl = input.siteUrl.replace(/\/$/, "");
  return `نان تارت عمده: ${input.businessName}؛ پیش‌نویس تحویل ${label} (${input.deliverySlot}) از ${input.bakeryName} آمادهٔ تأیید یا رد کردن است. تا پایان مهلت به حساب خود بروید: ${siteUrl}/account/b2b/weekly`;
}

export function b2bWeeklyOrderDateLabel(order: Pick<B2BWeeklyOrderData, "weekdays">, weekdays: readonly string[]): string {
  return order.weekdays.map((day) => weekdays[day] ?? "—").join("، ");
}

export function b2bWeeklyItemsTotal(items: B2BWeeklyOrderItem[]): number {
  return items.reduce((sum, item) => sum + item.wholesalePrice * item.qty, 0);
}

export function b2bWeeklyItemPriceLabel(price: number): string {
  return formatToman(price, false);
}

export function b2bWeeklyDraftMessage(result: {
  code?: unknown;
  productName?: unknown;
  available?: unknown;
  message?: unknown;
}): string {
  const code = typeof result.code === "string" ? result.code : "";
  const productName = typeof result.productName === "string" ? result.productName : "نان";
  const available = Number(result.available ?? 0);
  const faNumber = (value: number): string => value.toLocaleString("fa-IR", { useGrouping: false });
  switch (code) {
    case "b2b_weekly:not_found":
      return "پیش‌نویس پیدا نشد یا دیگر در دسترس نیست.";
    case "b2b_weekly:not_pending":
      return "این پیش‌نویس دیگر در انتظار تأیید یا رد کردن نیست.";
    case "b2b_weekly:draft_expired":
      return "مهلت تأیید یا رد این پیش‌نویس گذشته است.";
    case "b2b_weekly:product_missing":
      return `محصول «${productName}» در فهرست این نانوایی پیدا نشد؛ دوباره تلاش کنید.`;
    case "b2b_weekly:stock_unavailable":
      return `موجودی «${productName}» برای این روز کافی نیست؛ حداکثر ${faNumber(Math.max(0, available))} عدد قابل تأیید است.`;
    case "b2b_weekly:capacity_full":
      return `ظرفیت عمده‌فروشی «${productName}» برای این روز پر شده است؛ حداکثر ${faNumber(Math.max(0, available))} عدد.`;
    case "b2b_weekly:invalid_items":
      return "اقلام این پیش‌نویس معتبر نیست.";
    case "b2b_weekly:invalid_action":
      return "اقدام درخواستی معتبر نیست.";
    case "b2b_weekly:not_approved":
      return "فقط خریداران تأییدشدهٔ عمده می‌توانند سفارش هفتگی بسازند.";
    case "b2b_weekly:one_open":
      return "شما یک سفارش هفتگی عمده دارید؛ برای ساخت سفارش تازه، اول سفارش فعلی را لغو کنید.";
    case "b2b_weekly:address_required":
      return "برای ارسال با پیک، نشانی کامل تحویل را وارد کنید.";
    case "b2b_weekly:invalid_method":
      return "روش تحویل معتبر نیست.";
    case "b2b_weekly:invalid_slot":
      return "بازهٔ تحویل معتبر نیست.";
    case "b2b_weekly:days_required":
      return "دست‌کم یک روز هفته را انتخاب کنید.";
    case "b2b_weekly:items_required":
      return "دست‌کم یک نان و تعداد آن را انتخاب کنید.";
    case "b2b_weekly:invalid_weekday":
      return "روز هفتهٔ انتخاب‌شده معتبر نیست.";
    case "b2b_weekly:duplicate_day":
      return "روز هفتهٔ تکراری انتخاب شده است.";
    default:
      return typeof result.message === "string" && result.message
        ? result.message
        : "انجام این کار ممکن نشد؛ دوباره تلاش کنید.";
  }
}
