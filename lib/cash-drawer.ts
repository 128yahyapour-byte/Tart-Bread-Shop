import type { DbClient } from "@/lib/db-client";
import { dayEndISO, dayStartISO } from "@/lib/admin/tehran";

export type CashDrawerOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  total: number;
  status: string;
  payment_method: string;
  payment_status: string;
  delivery_method: string;
  receipt_status: string | null;
  receipt_path: string | null;
  cash_received_at: string | null;
  courier_handover_at: string | null;
  created_at: string;
};

export type CashDrawerSummary = {
  cashOnDelivery: number;
  cashReceived: number;
  cardPending: number;
  cardApproved: number;
  onlinePaid: number;
  orderCount: number;
};

export type CashDrawerClose = {
  id: string;
  close_date: string;
  counted_cash: number;
  expected_cash: number;
  difference: number;
  note: string | null;
  closed_by: string | null;
  closed_at: string;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_note: string | null;
};

export type CourierCashHandover = {
  id: string;
  courierId: string;
  courierName: string;
  amount: number;
  countedAmount: number;
  difference: number;
  orderCount: number;
  note: string | null;
  status: "pending" | "confirmed";
  createdAt: string;
  confirmedAt: string | null;
  confirmedByName: string | null;
  adminNote: string | null;
};

export type CashDrawerData = {
  date: string;
  summary: CashDrawerSummary;
  orders: CashDrawerOrder[];
  close: CashDrawerClose | null;
  courierHandovers: CourierCashHandover[];
};

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isCashDrawerDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

export function tehranDateKey(value: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(
    typeof value === "string" ? new Date(value) : value
  );
}

export function isCashDrawerClosed(close: CashDrawerClose | null): boolean {
  return Boolean(close && !close.reopened_at);
}

/** همهٔ محاسبه‌های صندوق روز فقط از روی سفارش‌های ذخیره‌شده انجام می‌شود. */
export function summarizeCashDrawerOrders(orders: CashDrawerOrder[]): CashDrawerSummary {
  const active = orders.filter((order) => !["cancelled", "returned"].includes(order.status));
  const sum = (predicate: (order: CashDrawerOrder) => boolean): number =>
    active.filter(predicate).reduce((total, order) => total + Number(order.total || 0), 0);

  return {
    cashOnDelivery: sum((order) => order.payment_method === "cash_on_delivery"),
    cashReceived: sum(
      (order) =>
        order.payment_method === "cash_on_delivery" &&
        (Boolean(order.cash_received_at) || order.payment_status === "paid")
    ),
    cardPending: sum(
      (order) =>
        order.payment_method === "card_to_card" &&
        order.payment_status !== "paid" &&
        order.receipt_status === "pending"
    ),
    cardApproved: sum(
      (order) => order.payment_method === "card_to_card" && order.payment_status === "paid"
    ),
    onlinePaid: sum(
      (order) => order.payment_method === "online" && order.payment_status === "paid"
    ),
    orderCount: active.length
  };
}

export async function loadCashDrawerData(
  supabase: DbClient,
  date: string
): Promise<CashDrawerData> {
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, total, status, payment_method, payment_status, delivery_method, receipt_status, receipt_path, cash_received_at, courier_handover_at, created_at"
    )
    .gte("created_at", dayStartISO(date))
    .lte("created_at", dayEndISO(date))
    .order("created_at", { ascending: false });
  if (ordersError) {
    throw new Error("سفارش‌های این روز بارگذاری نشد؛ اجرای مهاجرت صندوق روز را بررسی کنید.");
  }

  const { data: close, error: closeError } = await supabase
    .from("daily_cash_closes")
    .select(
      "id, close_date, counted_cash, expected_cash, difference, note, closed_by, closed_at, reopened_by, reopened_at, reopen_note"
    )
    .eq("close_date", date)
    .maybeSingle();
  if (closeError) {
    throw new Error("وضعیت بستن حساب این روز خوانده نشد؛ اجرای مهاجرت صندوق روز را بررسی کنید.");
  }

  const rows = (orders ?? []) as CashDrawerOrder[];

  /* تحویل‌های نقد پیک به صندوق در همان روز تهران؛ اگر مهاجرت هنوز اجرا نشده باشد، خالی برمی‌گردد. */
  let courierHandovers: CourierCashHandover[] = [];
  try {
    const { data: handovers } = await supabase
      .from("courier_cash_handovers")
      .select("id, courier_id, amount, counted_amount, difference, order_count, note, status, created_at, confirmed_at, confirmed_by, admin_note")
      .gte("created_at", dayStartISO(date))
      .lte("created_at", dayEndISO(date))
      .order("created_at", { ascending: false });
    const list = (handovers ?? []) as any[];
    if (list.length) {
      const courierIds = [...new Set(list.map((row) => String(row.courier_id)).filter(Boolean))];
      const adminIds = [...new Set(list.map((row) => row.confirmed_by).filter(Boolean).map(String))];
      const [{ data: courierRows }, { data: adminRows }] = await Promise.all([
        supabase.from("delivery_persons").select("id, full_name").in("id", courierIds),
        adminIds.length ? supabase.from("admin_users").select("id, full_name").in("id", adminIds) : Promise.resolve({ data: [] })
      ]);
      const courierNames = new Map(((courierRows ?? []) as any[]).map((row) => [String(row.id), String(row.full_name ?? "")]));
      const adminNames = new Map(((adminRows ?? []) as any[]).map((row) => [String(row.id), String(row.full_name ?? "")]));
      courierHandovers = list.map((row) => ({
        id: String(row.id),
        courierId: String(row.courier_id),
        courierName: courierNames.get(String(row.courier_id)) ?? "پیک",
        amount: Number(row.amount) || 0,
        countedAmount: Number(row.counted_amount) || 0,
        difference: Number(row.difference) || 0,
        orderCount: Number(row.order_count) || 0,
        note: row.note ? String(row.note) : null,
        status: row.status === "confirmed" ? "confirmed" : "pending",
        createdAt: String(row.created_at ?? ""),
        confirmedAt: row.confirmed_at ? String(row.confirmed_at) : null,
        confirmedByName: row.confirmed_by ? adminNames.get(String(row.confirmed_by)) ?? null : null,
        adminNote: row.admin_note ? String(row.admin_note) : null
      }));
    }
  } catch {
    courierHandovers = [];
  }

  return {
    date,
    summary: summarizeCashDrawerOrders(rows),
    orders: rows,
    close: (close ?? null) as CashDrawerClose | null,
    courierHandovers
  };
}
