import type { DbClient } from "@/lib/db-client";
import type { AdminRecord } from "@/lib/auth/session";
import { dailyStockRemaining, dailyStockUsedToday, dayEndISO, dayStartISO, tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { isSmsReady } from "@/lib/auth/sms";
import { isOnlinePaymentAvailable } from "@/lib/env";
import { hasAdminPermission, type AdminRole } from "@/lib/auth/permissions";

export type PosProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  weightGrams: number | null;
  availableToday: boolean;
  remaining: number;
  dailyStock: number;
  minQty: number;
  maxQty: number;
  imageUrl: string | null;
  imageAlt: string;
  categoryName: string | null;
};

export type PosSaleItem = { name: string; quantity: number; unitPrice: number; lineTotal: number };

export type PosSale = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  createdAt: string;
  posShiftId: string | null;
  shiftClosed: boolean;
  voidReason: string | null;
  items: PosSaleItem[];
};

export type PosShift = {
  id: string;
  openedAt: string;
  openedByName: string | null;
  openingCash: number;
  closedAt: string | null;
  closedByName: string | null;
  countedCash: number | null;
  expectedCash: number | null;
  difference: number | null;
  note: string | null;
  reopenedAt: string | null;
  salesCount: number;
  cashSales: number;
  cardSales: number;
  onlineSales: number;
  totalSales: number;
  cashExpected: number;
};

export type PosPickupOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  status: string;
  statusLabel: string;
  slot: string | null;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  items: PosSaleItem[];
};

export type PosState = {
  today: string;
  todayLabel: string;
  products: PosProduct[];
  openShift: PosShift | null;
  lastClosedShift: PosShift | null;
  todaySales: PosSale[];
  pickupOrders: PosPickupOrder[];
  smsReady: boolean;
  onlineAvailable: boolean;
  canDiscount: boolean;
  canReopen: boolean;
  canOpenShift: boolean;
  adminName: string;
  error: string | null;
};

const paymentLabels: Record<string, string> = {
  online: "آنلاین",
  cash_on_delivery: "نقد",
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حواله",
  wholesale_credit: "اعتباری"
};

export function posPaymentLabel(method: string): string {
  return paymentLabels[method] ?? method;
}

export function posPaymentMethodKey(method: string): "cash" | "card" | "online" | "other" {
  if (method === "cash_on_delivery") return "cash";
  if (method === "card_to_card") return "card";
  if (method === "online") return "online";
  return "other";
}

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "مرجوعی"
};

export function posStatusLabel(status: string): string {
  return statusLabels[status] ?? status;
}

function isClosedShift(row: { closed_at?: string | null; reopened_at?: string | null } | null | undefined): boolean {
  return Boolean(row?.closed_at && !row?.reopened_at);
}

async function loadItemsMap(supabase: DbClient, orderIds: string[]): Promise<Record<string, PosSaleItem[]>> {
  const map: Record<string, PosSaleItem[]> = {};
  if (!orderIds.length) return map;
  const { data } = await supabase
    .from("order_items")
    .select("order_id, product_name, quantity, unit_price, line_total")
    .in("order_id", orderIds);
  for (const item of (data ?? []) as any[]) {
    const key = String(item.order_id);
    (map[key] ??= []).push({
      name: String(item.product_name ?? ""),
      quantity: Number(item.quantity) || 0,
      unitPrice: Number(item.unit_price) || 0,
      lineTotal: Number(item.line_total) || 0
    });
  }
  return map;
}

async function loadShiftSummary(
  supabase: DbClient,
  shiftRow: any | null
): Promise<PosShift | null> {
  if (!shiftRow) return null;
  let salesCount = 0;
  let cashSales = 0;
  let cardSales = 0;
  let onlineSales = 0;
  const { data: sales } = await supabase
    .from("orders")
    .select("total, payment_method, status")
    .eq("pos_shift_id", shiftRow.id);
  for (const row of (sales ?? []) as any[]) {
    if (row.status === "cancelled" || row.status === "returned") continue;
    salesCount += 1;
    const total = Number(row.total) || 0;
    if (row.payment_method === "cash_on_delivery") cashSales += total;
    else if (row.payment_method === "card_to_card") cardSales += total;
    else if (row.payment_method === "online") onlineSales += total;
  }
  const openingCash = Number(shiftRow.opening_cash) || 0;
  return {
    id: String(shiftRow.id),
    openedAt: String(shiftRow.opened_at ?? ""),
    openedByName: shiftRow.opened_by_name ?? null,
    openingCash,
    closedAt: shiftRow.closed_at ? String(shiftRow.closed_at) : null,
    closedByName: shiftRow.closed_by_name ?? null,
    countedCash: shiftRow.counted_cash === null || shiftRow.counted_cash === undefined ? null : Number(shiftRow.counted_cash),
    expectedCash: shiftRow.expected_cash === null || shiftRow.expected_cash === undefined ? null : Number(shiftRow.expected_cash),
    difference: shiftRow.difference === null || shiftRow.difference === undefined ? null : Number(shiftRow.difference),
    note: shiftRow.note ? String(shiftRow.note) : null,
    reopenedAt: shiftRow.reopened_at ? String(shiftRow.reopened_at) : null,
    salesCount,
    cashSales,
    cardSales,
    onlineSales,
    totalSales: cashSales + cardSales + onlineSales,
    cashExpected: openingCash + cashSales
  };
}

async function adminNameMap(supabase: DbClient, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const { data } = await supabase.from("admin_users").select("id, full_name").in("id", unique);
  return new Map(((data ?? []) as any[]).map((row) => [String(row.id), String(row.full_name ?? "")]));
}

export async function loadPosState(supabase: DbClient, admin: AdminRecord): Promise<PosState> {
  const today = tehranToday();
  const todayLabel = formatJalali(`${today}T12:00:00+03:30`, true);
  const empty: PosState = {
    today,
    todayLabel,
    products: [],
    openShift: null,
    lastClosedShift: null,
    todaySales: [],
    pickupOrders: [],
    smsReady: await isSmsReady().catch(() => false),
    onlineAvailable: isOnlinePaymentAvailable(),
    canDiscount: hasAdminPermission(admin, "pos.discount"),
    canReopen: admin.role === "super_admin",
    canOpenShift: true,
    adminName: admin.full_name,
    error: null
  };

  try {
    const { data: productRows, error: productsError } = await supabase
      .from("products")
      .select(
        "id, name, slug, price, weight_grams, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty, categories(name), product_images(url, alt_text, is_cover, sort_order)"
      )
      .eq("is_active", true)
      .order("name");
    if (productsError) throw new Error("خواندن محصول‌های صندوق انجام نشد.");

    const products: PosProduct[] = ((productRows ?? []) as any[]).map((product) => {
      const images = Array.isArray(product.product_images) ? product.product_images : [];
      const cover = images.find((image: any) => image.is_cover) ?? images[0] ?? null;
      const used = dailyStockUsedToday(product, today);
      const remaining = !product.is_available_today ? 0 : dailyStockRemaining(product.daily_stock, used);
      return {
        id: String(product.id),
        name: String(product.name ?? ""),
        slug: String(product.slug ?? ""),
        price: Number(product.price) || 0,
        weightGrams: product.weight_grams ? Number(product.weight_grams) : null,
        availableToday: Boolean(product.is_available_today),
        remaining,
        dailyStock: Number(product.daily_stock) || 0,
        minQty: Math.max(1, Number(product.min_order_qty) || 1),
        maxQty: Math.max(1, Number(product.max_order_qty) || 99),
        imageUrl: cover?.url ? String(cover.url) : null,
        imageAlt: cover?.alt_text ? String(cover.alt_text) : String(product.name ?? ""),
        categoryName: product.categories?.name ? String(product.categories.name) : null
      };
    });

    const { data: openShiftRow } = await supabase
      .from("pos_shifts")
      .select("*")
      .is("closed_at", null)
      .order("opened_at", { ascending: false })
      .maybeSingle();
    const { data: lastClosedRow } = await supabase
      .from("pos_shifts")
      .select("*")
      .not("closed_at", "is", null)
      .order("closed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const adminIds = [openShiftRow?.opened_by, openShiftRow?.closed_by, lastClosedRow?.opened_by, lastClosedRow?.closed_by].filter(
      (value): value is string => typeof value === "string" && value.length > 0
    );
    const names = await adminNameMap(supabase, adminIds);
    const decorateShift = (row: any | null) =>
      row
        ? {
            ...row,
            opened_by_name: names.get(String(row.opened_by ?? "")) ?? null,
            closed_by_name: names.get(String(row.closed_by ?? "")) ?? null
          }
        : null;

    const [openShift, lastClosedShift] = await Promise.all([
      loadShiftSummary(supabase, decorateShift(openShiftRow)),
      loadShiftSummary(supabase, decorateShift(lastClosedRow))
    ]);

    const { data: saleRows, error: salesError } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_name, customer_phone, payment_method, payment_status, status, subtotal, discount_amount, total, created_at, pos_shift_id, pos_void_reason"
      )
      .eq("source", "pos")
      .gte("created_at", dayStartISO(today))
      .lte("created_at", dayEndISO(today))
      .order("created_at", { ascending: false })
      .limit(80);
    if (salesError) throw new Error("خواندن فروش‌های امروز صندوق انجام نشد.");

    const sales = (saleRows ?? []) as any[];
    const saleIds = sales.map((row) => String(row.id));
    const shiftIds = [...new Set(sales.map((row) => row.pos_shift_id).filter(Boolean).map(String))];
    const itemsMap = await loadItemsMap(supabase, saleIds);
    const shiftClosedMap = new Map<string, boolean>();
    if (shiftIds.length) {
      const { data: shiftRows } = await supabase
        .from("pos_shifts")
        .select("id, closed_at, reopened_at")
        .in("id", shiftIds);
      for (const row of (shiftRows ?? []) as any[]) {
        shiftClosedMap.set(String(row.id), Boolean(row.closed_at));
      }
    }

    const todaySales: PosSale[] = sales.map((row) => ({
      id: String(row.id),
      orderNumber: String(row.order_number ?? ""),
      customerName: String(row.customer_name ?? ""),
      customerPhone: String(row.customer_phone ?? ""),
      paymentMethod: String(row.payment_method ?? ""),
      paymentStatus: String(row.payment_status ?? ""),
      status: String(row.status ?? ""),
      subtotal: Number(row.subtotal) || 0,
      discountAmount: Number(row.discount_amount) || 0,
      total: Number(row.total) || 0,
      createdAt: String(row.created_at ?? ""),
      posShiftId: row.pos_shift_id ? String(row.pos_shift_id) : null,
      shiftClosed: row.pos_shift_id ? Boolean(shiftClosedMap.get(String(row.pos_shift_id))) : false,
      voidReason: row.pos_void_reason ? String(row.pos_void_reason) : null,
      items: itemsMap[String(row.id)] ?? []
    }));

    const { data: pickupRows } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_name, customer_phone, status, delivery_time_slot, payment_method, payment_status, total"
      )
      .eq("delivery_method", "pickup")
      .eq("delivery_date", today)
      .in("status", ["confirmed", "ready"])
      .neq("source", "pos")
      .order("created_at", { ascending: true })
      .limit(40);
    const pickups = (pickupRows ?? []) as any[];
    const pickupItems = await loadItemsMap(supabase, pickups.map((row) => String(row.id)));
    const pickupOrders: PosPickupOrder[] = pickups.map((row) => ({
      id: String(row.id),
      orderNumber: String(row.order_number ?? ""),
      customerName: String(row.customer_name ?? ""),
      customerPhone: String(row.customer_phone ?? ""),
      status: String(row.status ?? ""),
      statusLabel: posStatusLabel(String(row.status ?? "")),
      slot: row.delivery_time_slot ? String(row.delivery_time_slot) : null,
      paymentMethod: String(row.payment_method ?? ""),
      paymentStatus: String(row.payment_status ?? ""),
      total: Number(row.total) || 0,
      items: pickupItems[String(row.id)] ?? []
    }));

    return {
      ...empty,
      products,
      openShift,
      lastClosedShift,
      todaySales,
      pickupOrders,
      canOpenShift: !openShift
    };
  } catch (error) {
    return {
      ...empty,
      error: error instanceof Error ? error.message : "خواندن اطلاعات صندوق حضوری انجام نشد؛ اجرای مهاجرت پایگاه‌داده را بررسی کنید."
    };
  }
}

export function posReceiptText(sale: {
  orderNumber: string;
  createdAtLabel: string;
  items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discountAmount: number;
  total: number;
  paymentMethodLabel: string;
  customerName: string;
}): string {
  const lines = [
    "نان تارت کاشمر",
    "رسید فروش حضوری",
    "------------------------",
    `شماره: ${sale.orderNumber}`,
    `تاریخ: ${sale.createdAtLabel}`,
    sale.customerName ? `مشتری: ${sale.customerName}` : "",
    "------------------------",
    ...sale.items.map((item) => `${item.name} ×${faNumber(item.quantity)} — ${formatToman(item.lineTotal, false)}`),
    "------------------------",
    `جمع: ${formatToman(sale.subtotal, false)} تومان`,
    sale.discountAmount > 0 ? `تخفیف: ${formatToman(sale.discountAmount, false)} تومان` : "",
    `قابل پرداخت: ${formatToman(sale.total, false)} تومان`,
    `پرداخت: ${sale.paymentMethodLabel}`,
    "------------------------",
    "پخت با عشق — مجتمع نان تارت"
  ];
  return lines.filter(Boolean).join("\n");
}

export function roleCanReopenPos(role: AdminRole): boolean {
  return role === "super_admin";
}
