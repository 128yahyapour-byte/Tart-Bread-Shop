import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";

/**
 * تختهٔ پخت امروز برای آشپزخانه: سفارش‌های امروز تهران که در جریان‌اند
 * (تأییدشده، در حال پخت، آمادهٔ تحویل یا در مسیر ارسال)، به تفکیک بازهٔ تحویل
 * و روش (حضوری/پیک). تغییر وضعیت از همان مسیر «تغییر وضعیت سفارش» انجام می‌شود.
 */

export const BAKE_BOARD_STATUSES = ["confirmed", "baking", "ready", "out_for_delivery"] as const;

export const BAKE_BOARD_STATUS_LABELS: Record<string, string> = {
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده"
};

/** گام بعدی هر وضعیت در مسیر تأیید → در حال پخت → آماده → ارسال → تحویل */
export const BAKE_BOARD_NEXT: Record<string, { status: string; label: string }> = {
  confirmed: { status: "baking", label: "شروع پخت" },
  baking: { status: "ready", label: "آماده شد" },
  ready: { status: "out_for_delivery", label: "تحویل به پیک" },
  out_for_delivery: { status: "delivered", label: "تحویل شد" }
};

export interface BakeBoardItem {
  name: string;
  quantity: number;
  notes: string | null;
}

export interface BakeBoardOrder {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  customerName: string;
  method: string;
  address: string | null;
  deliveryNotes: string | null;
  slot: string | null;
  slotLabel: string;
  slotTime: string;
  items: BakeBoardItem[];
  next: { status: string; label: string } | null;
}

export interface BakeBoardColumn {
  slot: string | null;
  label: string;
  time: string;
  count: number;
  pickup: BakeBoardOrder[];
  courier: BakeBoardOrder[];
}

export interface BakeBoardData {
  date: string;
  total: number;
  columns: BakeBoardColumn[];
}

/** «صبح (۶ تا ۱۱)» → نام کوتاه بازه و ساعت آن */
function splitSlot(slot: string | null): { label: string; time: string } {
  if (!slot) return { label: "بدون بازه", time: "" };
  const index = slot.indexOf(" (");
  if (index < 0) return { label: slot, time: "" };
  return { label: slot.slice(0, index), time: slot.slice(index + 2).replace(/\)\s*$/, "") };
}

export async function getBakeBoardData(
  today = tehranToday()
): Promise<{ data: BakeBoardData | null; error: string | null }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { data: null, error: "پایگاه‌داده متصل نیست؛ متغیر DATABASE_URL را تنظیم کنید." };

  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, order_number, status, customer_name, delivery_method, delivery_time_slot, delivery_address, delivery_notes, created_at")
    .eq("delivery_date", today)
    .in("status", [...BAKE_BOARD_STATUSES])
    .order("created_at");
  if (error) return { data: null, error: "خواندن سفارش‌های آشپزخانه انجام نشد؛ دوباره تلاش کنید." };

  const rows = (orders ?? []) as {
    id: string;
    order_number: string;
    status: string;
    customer_name: string;
    delivery_method: string;
    delivery_time_slot: string | null;
    delivery_address: string | null;
    delivery_notes: string | null;
    created_at: string;
  }[];
  const orderIds = rows.map((row) => row.id);
  const { data: items, error: itemsError } = orderIds.length
    ? await supabase.from("order_items").select("order_id, product_name, quantity, notes").in("order_id", orderIds)
    : { data: [], error: null };
  if (itemsError) return { data: null, error: "خواندن اقلام سفارش‌ها انجام نشد؛ دوباره تلاش کنید." };

  const itemsByOrder = new Map<string, BakeBoardItem[]>();
  for (const item of (items ?? []) as { order_id: string; product_name: string; quantity: number; notes: string | null }[]) {
    itemsByOrder.set(item.order_id, [
      ...(itemsByOrder.get(item.order_id) ?? []),
      { name: item.product_name, quantity: Number(item.quantity ?? 0), notes: item.notes ?? null }
    ]);
  }

  const toOrder = (row: (typeof rows)[number]): BakeBoardOrder => {
    const { label, time } = splitSlot(row.delivery_time_slot);
    return {
      id: row.id,
      orderNumber: row.order_number,
      status: row.status,
      statusLabel: BAKE_BOARD_STATUS_LABELS[row.status] ?? row.status,
      customerName: row.customer_name,
      method: row.delivery_method,
      address: row.delivery_address ?? null,
      deliveryNotes: row.delivery_notes ?? null,
      slot: row.delivery_time_slot,
      slotLabel: label,
      slotTime: time,
      items: itemsByOrder.get(row.id) ?? [],
      next: BAKE_BOARD_NEXT[row.status] ?? null
    };
  };

  const knownSlots = [...DELIVERY_SLOTS] as string[];
  const columns: BakeBoardColumn[] = knownSlots.map((slot) => {
    const { label, time } = splitSlot(slot);
    const list = rows.filter((row) => row.delivery_time_slot === slot).map(toOrder);
    return {
      slot,
      label,
      time,
      count: list.length,
      pickup: list.filter((order) => order.method === "pickup"),
      courier: list.filter((order) => order.method === "courier")
    };
  });

  // سفارش‌هایی با بازهٔ ثبت‌نشده یا ناشناخته در ستون جداگانه می‌آیند تا از تخته جا نیفتند.
  const otherOrders = rows.filter((row) => !row.delivery_time_slot || !knownSlots.includes(row.delivery_time_slot)).map(toOrder);
  if (otherOrders.length) {
    columns.push({
      slot: null,
      label: "بدون بازه",
      time: "",
      count: otherOrders.length,
      pickup: otherOrders.filter((order) => order.method === "pickup"),
      courier: otherOrders.filter((order) => order.method === "courier")
    });
  }

  return { data: { date: today, total: rows.length, columns }, error: null };
}
