export type B2BBuyerStatus = "pending" | "approved" | "rejected";

export const B2B_BUYER_STATUS_LABELS: Record<B2BBuyerStatus, string> = {
  pending: "در انتظار تأیید",
  approved: "تأییدشده",
  rejected: "ردشده"
};

export type B2BOrderStatus =
  | "new"
  | "accepted"
  | "preparing"
  | "ready"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "rejected";

export const B2B_ORDER_STATUS_LABELS: Record<B2BOrderStatus, string> = {
  new: "ثبت‌شده",
  accepted: "تأییدشده",
  preparing: "در حال آماده‌سازی",
  ready: "آماده",
  shipped: "در حال ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  rejected: "ردشده"
};

export const B2B_PICKUP_FLOW: B2BOrderStatus[] = ["new", "accepted", "preparing", "ready", "delivered"];
export const B2B_COURIER_FLOW: B2BOrderStatus[] = ["new", "accepted", "preparing", "ready", "shipped", "delivered"];

export function b2bOrderFlow(deliveryMethod: string): B2BOrderStatus[] {
  return deliveryMethod === "courier" ? B2B_COURIER_FLOW : B2B_PICKUP_FLOW;
}

export function b2bOrderStatusLabel(status: string): string {
  return B2B_ORDER_STATUS_LABELS[status as B2BOrderStatus] ?? status;
}

export function b2bBuyerStatusLabel(status: string): string {
  return B2B_BUYER_STATUS_LABELS[status as B2BBuyerStatus] ?? status;
}

export const B2B_PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: "پرداخت‌نشده",
  partial: "پرداخت جزئی",
  paid: "پرداخت‌شده",
  failed: "ناموفق"
};

export function b2bPaymentStatusLabel(status: string): string {
  return B2B_PAYMENT_STATUS_LABELS[status] ?? status;
}

/** نرخ کمیسیون فروش عمده (۵٪) برای نمای تسویهٔ هر نانوایی */
export const B2B_COMMISSION_RATE = 0.05;

export function b2bCommission(sales: number): number {
  return Math.round(Math.max(0, sales) * B2B_COMMISSION_RATE);
}
