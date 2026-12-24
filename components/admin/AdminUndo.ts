"use client";

import { showAdminToast } from "@/components/admin/AdminToast";

/**
 * برگرداندن آخرین تغییر وضعیت سفارش از همان مسیر سرور تغییر وضعیت؛ سرور
 * خودش بررسی می‌کند که وضعیت از آن پس عوض نشده باشد و برگرداندن را اتمیک با
 * ثبت در تاریخچه و audit log انجام می‌دهد.
 */
export async function requestOrderStatusUndo(input: {
  orderId: string;
  orderNumber: string;
  currentStatus: string;
  previousStatus: string;
}): Promise<boolean> {
  try {
    const response = await fetch(`/api/admin/orders/${encodeURIComponent(input.orderId)}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: input.previousStatus,
        undo: true,
        fromStatus: input.currentStatus,
        note: ""
      })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      showAdminToast("err", result.message ?? "برگرداندن وضعیت سفارش انجام نشد؛ دوباره تلاش کنید.");
      return false;
    }
    showAdminToast("ok", result.message ?? `وضعیت سفارش «${input.orderNumber}» برگردانده شد.`);
    return true;
  } catch {
    showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    return false;
  }
}
