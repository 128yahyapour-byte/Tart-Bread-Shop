import type { DbClient } from "@/lib/db-client";
import { tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";

/**
 * پیشنهاد مقدار پخت امروز: میانگین فروش همان روز هفته در چهار هفتهٔ گذشته.
 * فقط وقتی پیشنهاد داده می‌شود که دست‌کم دو هفتهٔ گذشته سفارش ثبت‌شده داشته باشند.
 */

export type BakeSuggestion = {
  suggested: number | null;
  average: number | null;
  weeks: number;
  note: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function shiftDate(date: string, days: number): string {
  const base = new Date(`${date}T12:00:00Z`).getTime();
  return new Date(base + days * DAY_MS).toISOString().slice(0, 10);
}

/** تاریخ‌های همان روز هفته در چهار هفتهٔ گذشته (بدون خود امروز) */
export function sameWeekdayDates(today: string, weeks = 4): string[] {
  const dates: string[] = [];
  for (let index = 1; index <= weeks; index += 1) dates.push(shiftDate(today, -7 * index));
  return dates;
}

export function weekdayLabel(date: string): string {
  const weekdays = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
  return weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "";
}

export async function loadBakeSuggestions(
  supabase: DbClient,
  today = tehranToday()
): Promise<Map<string, BakeSuggestion>> {
  const suggestions = new Map<string, BakeSuggestion>();
  const dates = sameWeekdayDates(today);
  const dateLabels = new Map(dates.map((date) => [date, formatJalali(`${date}T12:00:00+03:30`, true)]));

  const { data: orderRows, error: ordersError } = await supabase
    .from("orders")
    .select("id, delivery_date, status")
    .in("delivery_date", dates)
    .neq("status", "cancelled")
    .neq("status", "returned")
    .limit(2000);
  if (ordersError) return suggestions;

  const orders = (orderRows ?? []) as { id: string; delivery_date: string | null }[];
  if (!orders.length) return suggestions;

  const dateByOrder = new Map(orders.map((order) => [String(order.id), String(order.delivery_date ?? "")]));
  const orderIds = orders.map((order) => String(order.id));
  const { data: itemRows, error: itemsError } = await supabase
    .from("order_items")
    .select("order_id, product_id, quantity")
    .in("order_id", orderIds)
    .not("product_id", "is", null);
  if (itemsError) return suggestions;

  const perProductDate = new Map<string, Map<string, number>>();
  for (const item of (itemRows ?? []) as { order_id: string; product_id: string | null; quantity: number }[]) {
    if (!item.product_id) continue;
    const date = dateByOrder.get(String(item.order_id));
    if (!date) continue;
    const byDate = perProductDate.get(item.product_id) ?? new Map<string, number>();
    byDate.set(date, (byDate.get(date) ?? 0) + (Number(item.quantity) || 0));
    perProductDate.set(item.product_id, byDate);
  }

  const dayName = weekdayLabel(today);
  for (const [productId, byDate] of perProductDate) {
    const activeDates = [...byDate.entries()].filter(([, qty]) => qty > 0);
    const weeks = activeDates.length;
    if (weeks < 2) {
      suggestions.set(productId, {
        suggested: null,
        average: null,
        weeks,
        note: `دادهٔ کافی نیست؛ فقط ${weeks === 0 ? "هیچ" : weeks.toLocaleString("fa-IR")} هفتهٔ ${dayName} گذشته فروش ثبت شده است.`
      });
      continue;
    }
    const average = activeDates.reduce((sum, [, qty]) => sum + qty, 0) / weeks;
    suggestions.set(productId, {
      suggested: Math.max(1, Math.round(average)),
      average: Math.round(average * 10) / 10,
      weeks,
      note: `میانگین فروش ${dayName} در ${weeks.toLocaleString("fa-IR")} هفتهٔ گذشته (${activeDates
        .map(([date]) => dateLabels.get(date) ?? date)
        .join("، ")})`
    });
  }
  return suggestions;
}
