/**
 * وضعیت‌های درخواست عمده‌فروشی B2B و گذرهای مجاز — ماژول امن برای کلاینت و سرور.
 * پنل نانوایی (/bakery)، /b2b و پنل مدیریت همه از همین برچسب‌ها و رنگ‌ها استفاده
 * می‌کنند تا وضعیت‌ها همه‌جا یکسان دیده شوند.
 */

export const B2B_STATUSES = [
  "new",
  "accepted",
  "preparing",
  "ready",
  "shipped",
  "delivered",
  "rejected"
] as const;

export type B2BStatus = (typeof B2B_STATUSES)[number];

export const B2B_STATUS_LABELS: Record<B2BStatus, string> = {
  new: "درخواست تازه",
  accepted: "تأییدشده",
  preparing: "در حال آماده‌سازی",
  ready: "آماده",
  shipped: "ارسال",
  delivered: "تحویل",
  rejected: "ردشده"
};

export const B2B_STATUS_CHIP_CLASSES: Record<B2BStatus, string> = {
  new: "bg-tart-gold/15 text-tart-brown",
  accepted: "bg-tart-red/10 text-tart-red-dark",
  preparing: "bg-tart-gold/15 text-tart-brown",
  ready: "bg-tart-green/10 text-tart-green",
  shipped: "bg-tart-red/10 text-tart-red-dark",
  delivered: "bg-tart-green/10 text-tart-green",
  rejected: "bg-tart-charcoal/8 text-tart-muted"
};

export const B2B_ACTIONS = ["accept", "reject", "prepare", "ready", "ship", "deliver"] as const;

export type B2BAction = (typeof B2B_ACTIONS)[number];

export const B2B_ACTION_LABELS: Record<B2BAction, string> = {
  accept: "پذیرفتن",
  reject: "رد کردن",
  prepare: "در حال آماده‌سازی",
  ready: "آماده شد",
  ship: "ارسال شد",
  deliver: "تحویل شد"
};

const B2B_ACTION_TARGET: Record<B2BAction, B2BStatus> = {
  accept: "accepted",
  reject: "rejected",
  prepare: "preparing",
  ready: "ready",
  ship: "shipped",
  deliver: "delivered"
};

/** وضعیت‌هایی که هر اقدام از آن‌ها مجاز است */
const B2B_ACTION_FROM: Record<B2BAction, B2BStatus[]> = {
  accept: ["new"],
  reject: ["new", "accepted"],
  prepare: ["accepted"],
  ready: ["preparing"],
  ship: ["ready"],
  deliver: ["shipped"]
};

/** آیا گذر از وضعیت فعلی با این اقدام مجاز است؟ */
export function canApplyB2BAction(action: B2BAction, status: B2BStatus): boolean {
  return B2B_ACTION_FROM[action].includes(status);
}

/** اقدام‌های مجاز برای یک وضعیت (برای دکمه‌های رابط) */
export function allowedB2BActions(status: B2BStatus): B2BAction[] {
  return B2B_ACTIONS.filter((action) => canApplyB2BAction(action, status));
}

export function applyB2BAction(action: B2BAction): B2BStatus {
  return B2B_ACTION_TARGET[action];
}

export function b2bStatusLabel(status: string): string {
  return B2B_STATUS_LABELS[status as B2BStatus] ?? status;
}
