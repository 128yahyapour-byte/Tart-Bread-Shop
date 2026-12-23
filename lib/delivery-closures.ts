import { DELIVERY_METHODS, DELIVERY_SLOTS, isDeliveryDate } from "@/lib/delivery-slots";

export type DeliveryBlackoutRow = {
  delivery_date?: unknown;
  delivery_method?: unknown;
  closed_slots?: unknown;
};

export type DeliveryClosureState = {
  /** روزهایی که هر دو روش تحویل در همهٔ بازه‌ها بسته است (تعطیلی کامل نانوایی) */
  closedDates: string[];
  /** روزهایی که بخشی از روش‌ها یا بازه‌ها بسته است و تحویل هنوز ممکن است */
  partialDates: string[];
};

/**
 * روزهای تعطیل نانوایی را از ردیف‌های جدول محدودیت تحویل حساب می‌کند؛
 * هم مسیر عمومی تقویم سفارش و هم صفحهٔ تقویم پنل مدیریت از همین قاعده
 * استفاده می‌کنند تا رفتارشان یکی باشد.
 */
export function deliveryClosureState(rows: DeliveryBlackoutRow[]): DeliveryClosureState {
  const closedMethods = new Map<string, Set<string>>();
  const anyBlackout = new Set<string>();

  for (const row of rows) {
    const date = String(row.delivery_date ?? "");
    const method = String(row.delivery_method ?? "");
    if (!isDeliveryDate(date) || !DELIVERY_METHODS.some((entry) => entry === method)) continue;
    anyBlackout.add(date);

    const slots = Array.isArray(row.closed_slots) ? (row.closed_slots as unknown[]).map(String) : null;
    const allClosed = slots === null || DELIVERY_SLOTS.every((slot) => slots.includes(slot));
    if (!allClosed) continue;

    const methods = closedMethods.get(date) ?? new Set<string>();
    methods.add(method);
    closedMethods.set(date, methods);
  }

  const closedDates = [...closedMethods.entries()]
    .filter(([, methods]) => DELIVERY_METHODS.every((method) => methods.has(method)))
    .map(([date]) => date)
    .sort();
  const closedSet = new Set(closedDates);
  const partialDates = [...anyBlackout].filter((date) => !closedSet.has(date)).sort();

  return { closedDates, partialDates };
}
