import type { DbClient } from "@/lib/db-client";
import { tehranToday } from "@/lib/admin/tehran";
import { evaluateCourierAvailability, shiftLabel, workDaysLabel } from "@/lib/courier-rules";

const ACTIVE_STATUSES = ["new", "confirmed", "baking", "ready", "out_for_delivery"];
const STATUS_LABELS: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال"
};
const PAYMENT_LABELS: Record<string, string> = {
  online: "پرداخت آنلاین",
  cash_on_delivery: "پرداخت در محل",
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حواله",
  wholesale_credit: "اعتباری"
};
const SLOT_ORDER: Record<string, number> = {
  "صبح (۶ تا ۱۱)": 0,
  "ظهر (۱۱ تا ۱۶)": 1,
  "عصر (۱۶ تا ۲۱)": 2
};

export type CourierBoardOrder = {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  slot: string | null;
  deliveryDate: string | null;
  overdue: boolean;
};

export type CourierBoardCourier = {
  id: string;
  fullName: string;
  phone: string;
  vehicle: string | null;
  isActive: boolean;
  statusLabel: string;
  eligible: boolean;
  reason: string | null;
  activeCount: number;
  outForDeliveryCount: number;
  overdueCount: number;
  nextSlot: string | null;
  lastActivity: string | null;
  workDaysLabel: string;
  shiftLabel: string;
  zoneNames: string[];
  maxConcurrent: number;
  activeOrders: CourierBoardOrder[];
};

export type CourierBoardUnassigned = {
  id: string;
  orderNumber: string;
  customerName: string;
  slot: string | null;
  address: string;
  zoneName: string | null;
  paymentMethod: string;
  paymentLabel: string;
  deliveryDate: string | null;
  overdue: boolean;
};

export type CourierBoardData = {
  date: string;
  generatedAt: string;
  summary: { activeCouriers: number; openOrders: number; unassignedCount: number; overdueCount: number };
  couriers: CourierBoardCourier[];
  unassigned: CourierBoardUnassigned[];
};

export async function loadCourierBoardData(supabase: DbClient): Promise<CourierBoardData> {
  const today = tehranToday();
  const [couriersRes, zonesRes, ordersRes] = await Promise.all([
    supabase
      .from("delivery_persons")
      .select("id, full_name, phone, vehicle, is_active, work_days, shift_start, shift_end, zone_ids, max_concurrent, last_seen_at")
      .order("full_name"),
    supabase.from("delivery_zones").select("id, name").order("sort_order"),
    supabase
      .from("orders")
      .select(
        "id, order_number, status, customer_name, delivery_method, delivery_date, delivery_time_slot, delivery_address, delivery_zone_id, delivery_person_id, payment_method, courier_assigned_at, courier_picked_at, courier_delivered_at, created_at"
      )
      .eq("delivery_method", "courier")
      .in("status", ACTIVE_STATUSES)
      .lte("delivery_date", today)
      .order("created_at", { ascending: true })
  ]);
  if (couriersRes.error || ordersRes.error) {
    throw new Error("خواندن میز فرمان پیک‌ها انجام نشد؛ دوباره تلاش کنید.");
  }

  const zoneMap = new Map(((zonesRes.data ?? []) as any[]).map((row) => [String(row.id), String(row.name ?? "")]));
  const rows = (ordersRes.data ?? []) as any[];
  const courierRows = (couriersRes.data ?? []) as any[];
  const ordersByCourier = new Map<string, any[]>();
  const unassignedRows: any[] = [];

  for (const row of rows) {
    const courierId = row.delivery_person_id ? String(row.delivery_person_id) : "";
    if (courierId) {
      const list = ordersByCourier.get(courierId) ?? [];
      list.push(row);
      ordersByCourier.set(courierId, list);
    } else if (row.status === "ready") {
      unassignedRows.push(row);
    }
  }

  const toBoardOrder = (row: any): CourierBoardOrder => ({
    id: String(row.id),
    orderNumber: String(row.order_number ?? ""),
    status: String(row.status ?? ""),
    statusLabel: STATUS_LABELS[String(row.status)] ?? String(row.status ?? ""),
    slot: row.delivery_time_slot ? String(row.delivery_time_slot) : null,
    deliveryDate: row.delivery_date ? String(row.delivery_date) : null,
    overdue: Boolean(row.delivery_date && String(row.delivery_date) < today)
  });

  const couriers: CourierBoardCourier[] = courierRows.map((row) => {
    const id = String(row.id);
    const active = (ordersByCourier.get(id) ?? []).sort(
      (a, b) => (SLOT_ORDER[String(b.delivery_time_slot ?? "")] ?? 9) - (SLOT_ORDER[String(a.delivery_time_slot ?? "")] ?? 9)
    );
    const activeCount = active.length;
    const isActive = row.is_active !== false;
    const availability = evaluateCourierAvailability(row, { activeLoad: activeCount });
    const zoneIds = Array.isArray(row.zone_ids) ? row.zone_ids.map(String) : [];
    const slots = active.map((order) => String(order.delivery_time_slot ?? "")).filter(Boolean);
    slots.sort((a, b) => (SLOT_ORDER[a] ?? 9) - (SLOT_ORDER[b] ?? 9));
    const stamps = active
      .flatMap((order) => [order.courier_picked_at, order.courier_assigned_at, order.created_at])
      .filter(Boolean)
      .map((value) => String(value))
      .sort();
    return {
      id,
      fullName: String(row.full_name ?? ""),
      phone: String(row.phone ?? ""),
      vehicle: row.vehicle ? String(row.vehicle) : null,
      isActive,
      statusLabel: isActive ? availability.statusLabel : "غیرفعال",
      eligible: isActive && availability.eligible,
      reason: isActive ? availability.reason : "این پیک غیرفعال است.",
      activeCount,
      outForDeliveryCount: active.filter((order) => order.status === "out_for_delivery").length,
      overdueCount: active.filter((order) => order.delivery_date && String(order.delivery_date) < today).length,
      nextSlot: slots[0] ?? null,
      lastActivity: stamps.length ? stamps[stamps.length - 1] : row.last_seen_at ? String(row.last_seen_at) : null,
      workDaysLabel: workDaysLabel(row.work_days),
      shiftLabel: shiftLabel(row.shift_start, row.shift_end),
      zoneNames: zoneIds.map((zoneId) => zoneMap.get(zoneId)).filter((name): name is string => Boolean(name)),
      maxConcurrent: Math.max(1, Number(row.max_concurrent) || 3),
      activeOrders: active.slice(0, 8).map(toBoardOrder)
    };
  });

  const unassigned: CourierBoardUnassigned[] = unassignedRows
    .sort((a, b) => {
      const aOver = a.delivery_date && String(a.delivery_date) < today ? 1 : 0;
      const bOver = b.delivery_date && String(b.delivery_date) < today ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      return (SLOT_ORDER[String(a.delivery_time_slot ?? "")] ?? 9) - (SLOT_ORDER[String(b.delivery_time_slot ?? "")] ?? 9);
    })
    .map((row) => ({
      id: String(row.id),
      orderNumber: String(row.order_number ?? ""),
      customerName: String(row.customer_name ?? ""),
      slot: row.delivery_time_slot ? String(row.delivery_time_slot) : null,
      address: String(row.delivery_address ?? ""),
      zoneName: row.delivery_zone_id ? zoneMap.get(String(row.delivery_zone_id)) ?? null : null,
      paymentMethod: String(row.payment_method ?? ""),
      paymentLabel: PAYMENT_LABELS[String(row.payment_method)] ?? String(row.payment_method ?? ""),
      deliveryDate: row.delivery_date ? String(row.delivery_date) : null,
      overdue: Boolean(row.delivery_date && String(row.delivery_date) < today)
    }));

  return {
    date: today,
    generatedAt: new Date().toISOString(),
    summary: {
      activeCouriers: couriers.filter((courier) => courier.isActive).length,
      openOrders: rows.length,
      unassignedCount: unassigned.length,
      overdueCount: rows.filter((row) => row.delivery_date && String(row.delivery_date) < today).length
    },
    couriers,
    unassigned
  };
}
