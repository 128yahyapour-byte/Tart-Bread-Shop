/**
 * تاریخ تهران (UTC+۳:۳۰ — ایران از ۱۴۰۱ ساعت تابستانی ندارد).
 * مرز روز و بازه‌های آماری برای کوئری‌های دیتابیس.
 */

export function tehranToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
}

export function tehranDateNDaysAgo(days: number): string {
  const iso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date(iso));
}

export function dailyStockUsedToday(
  product: { daily_stock_used?: number | null; daily_stock_date?: string | null },
  today = tehranToday()
): number {
  if (product.daily_stock_date !== today) return 0;
  const used = Number(product.daily_stock_used ?? 0);
  return Number.isFinite(used) ? Math.max(0, used) : 0;
}

export function dailyStockRemaining(stock: number | null | undefined, used: number): number {
  const planned = Number(stock) || 0;
  return planned > 0 ? Math.max(0, planned - used) : -1;
}

/** شروع روز تهران به‌صورت ISO برای gte/lte در دیتابیس */
export function dayStartISO(dateStr: string): string {
  return `${dateStr}T00:00:00+03:30`;
}

export function dayEndISO(dateStr: string): string {
  return `${dateStr}T23:59:59.999+03:30`;
}

/** مجموع «total» سفارش‌ها در یک بازه، بدون لغوشده‌ها */
export function sumByDay(orders: { created_at: string; total: number }[], days: string[]): Map<string, number> {
  const map = new Map<string, number>(days.map((d) => [d, 0]));
  for (const order of orders) {
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date(order.created_at));
    if (map.has(key)) map.set(key, (map.get(key) ?? 0) + order.total);
  }
  return map;
}
