import type { DbClient } from "@/lib/db-client";
import { formatJalali, isJalaliLeap, jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";

const DAY_MS = 24 * 60 * 60 * 1000;
const TEHRAN_OFFSET_MS = 210 * 60 * 1000;
const MAX_ORDERS = 5000;

type ReportOrder = {
  id: string;
  created_at: string;
  total: number;
  payment_status: string;
  payment_method: string;
  delivery_method: string;
  customer_id?: string | null;
  customer_name: string;
  customer_phone: string;
  source?: string | null;
  subscription_id?: string | null;
  discount_amount?: number | null;
  discount_code?: string | null;
  status?: string | null;
  cancellation_reason?: string | null;
  delivery_person_id?: string | null;
  courier_picked_at?: string | null;
  courier_delivered_at?: string | null;
  delivery_date?: string | null;
  delivery_time_slot?: string | null;
  delivery_failed_reason?: string | null;
  delivery_failed_at?: string | null;
  delivered_at?: string | null;
};
type ReportItem = { order_id: string; product_id: string | null; product_name: string; quantity: number; line_total: number };

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

export type JalaliDateParts = { year: number; month: number; day: number };

export function parseJalaliDate(value: string): JalaliDateParts | null {
  const normalized = normalizeDigits(value.trim()).replace(/-/g, "/");
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : isJalaliLeap(year) ? 30 : 29;
  if (year < 1300 || year > 1500 || month < 1 || month > 12 || day < 1 || day > monthLength) return null;
  return { year, month, day };
}

function formatInputDate(parts: { jy: number; jm: number; jd: number }): string {
  return `${parts.jy}/${String(parts.jm).padStart(2, "0")}/${String(parts.jd).padStart(2, "0")}`;
}

export function defaultReportRange(now = new Date()): { from: string; to: string } {
  return {
    from: formatInputDate(toJalali(new Date(now.getTime() - 29 * DAY_MS))),
    to: formatInputDate(toJalali(now))
  };
}

function startOfTehranDay(parts: JalaliDateParts): number {
  const { gy, gm, gd } = toGregorian(parts.year, parts.month, parts.day);
  return Date.UTC(gy, gm - 1, gd) - TEHRAN_OFFSET_MS;
}

function dateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length < 7 ? "شمارهٔ پنهان" : `${digits.slice(0, 4)}•••${digits.slice(-2)}`;
}

function chunks<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) result.push(values.slice(index, index + size));
  return result;
}

async function fetchOrders(supabase: DbClient, from: number, to: number, full: boolean): Promise<ReportOrder[]> {
  const ordersQuery = full
    ? supabase.from("orders").select("id, created_at, total, payment_status, payment_method, delivery_method, customer_id, customer_name, customer_phone, source, subscription_id, discount_amount, discount_code, status, cancellation_reason, delivery_person_id, courier_picked_at, courier_delivered_at, delivery_date, delivery_time_slot, delivery_failed_reason, delivery_failed_at, delivered_at", { count: "exact" })
    : supabase.from("orders").select("id, created_at, total, payment_status", { count: "exact" });
  const { data, error, count } = await ordersQuery
    .gte("created_at", new Date(from).toISOString())
    .lt("created_at", new Date(to).toISOString())
    .order("created_at", { ascending: true })
    .range(0, MAX_ORDERS - 1);
  if (error) throw new Error("گزارش سفارش‌ها بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
  if ((count ?? 0) > MAX_ORDERS) throw new Error("تعداد سفارش‌های این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  return (data ?? []) as ReportOrder[];
}

async function fetchItems(supabase: DbClient, orderIds: string[]): Promise<ReportItem[]> {
  const groups = chunks(orderIds, 100);
  const results: ReportItem[] = [];
  for (let offset = 0; offset < groups.length; offset += 5) {
    const pageGroups = groups.slice(offset, offset + 5);
    const pages = await Promise.all(pageGroups.map(async (group) => {
      let from = 0;
      const rows: ReportItem[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("order_items")
          .select("order_id, product_id, product_name, quantity, line_total")
          .in("order_id", group)
          .range(from, from + 999);
        if (error) throw new Error("جزئیات اقلام سفارش بارگذاری نشد.");
        const page = (data ?? []) as ReportItem[];
        rows.push(...page);
        if (page.length < 1000) break;
        from += 1000;
      }
      return rows;
    }));
    for (const page of pages) results.push(...page);
  }
  return results;
}

async function fetchCategoryNames(supabase: DbClient, items: ReportItem[]): Promise<Map<string, string>> {
  const productIds = [...new Set(items.map((item) => item.product_id).filter((id): id is string => Boolean(id)))];
  const productGroups = chunks(productIds, 500);
  const productRows: { id: string; category_id: string | null }[] = [];
  for (const group of productGroups) {
    const { data, error } = await supabase.from("products").select("id, category_id").in("id", group);
    if (error) throw new Error("دسته‌بندی محصولات برای گزارش بارگذاری نشد.");
    productRows.push(...((data ?? []) as { id: string; category_id: string | null }[]));
  }
  const categoryIds = [...new Set(productRows.map((product) => product.category_id).filter((id): id is string => Boolean(id)))];
  const categoryGroups = chunks(categoryIds, 500);
  const categories: { id: string; name: string }[] = [];
  for (const group of categoryGroups) {
    const { data, error } = await supabase.from("categories").select("id, name").in("id", group);
    if (error) throw new Error("فهرست دسته‌بندی‌ها برای گزارش بارگذاری نشد.");
    categories.push(...((data ?? []) as { id: string; name: string }[]));
  }
  const labels = new Map(categories.map((category) => [category.id, category.name]));
  const productCategories = new Map(productRows.map((product) => [product.id, product.category_id ? labels.get(product.category_id) ?? "سایر" : "سایر"]));
  return new Map(items.map((item) => [item.product_id ?? item.product_name, item.product_id ? productCategories.get(item.product_id) ?? "سایر" : "سایر"]));
}

function localHour(date: Date): number {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", hourCycle: "h23" }).format(date);
  return Number(hour) % 24;
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

type ReportOrderSource = "web" | "phone" | "subscription";
type OrderSourceTotal = { source: ReportOrderSource; orders: number; revenue: number; paidOrders: number };
type SubscriptionSummary = {
  active: number;
  paused: number;
  cancelled: number;
  draftsBuilt: number;
  weeksConfirmed: number;
  weeksSkipped: number;
  paidOrders: number;
  conversionRate: number | null;
};
type LostDemandProduct = { productId: string; name: string; total: number; notified: number; waiting: number };
type LostDemandDay = { date: string; label: string; total: number; notified: number; waiting: number };
type LostDemandSummary = {
  total: number;
  notified: number;
  waiting: number;
  topProducts: LostDemandProduct[];
  days: LostDemandDay[];
};

const EMPTY_LOST_DEMAND: LostDemandSummary = { total: 0, notified: 0, waiting: 0, topProducts: [], days: [] };

type QualityProductSummary = { productId: string; name: string; checks: number; average: number };
type QualityDaySummary = { date: string; label: string; checks: number; average: number };
type QualitySummary = {
  totalChecks: number;
  overallAverage: number | null;
  products: QualityProductSummary[];
  bestProduct: QualityProductSummary | null;
  weakestProduct: QualityProductSummary | null;
  days: QualityDaySummary[];
};

const EMPTY_QUALITY: QualitySummary = {
  totalChecks: 0,
  overallAverage: null,
  products: [],
  bestProduct: null,
  weakestProduct: null,
  days: []
};

type DiscountCodeReport = { code: string; discount: number; orders: number };
type DiscountSummary = {
  totalDiscount: number;
  discountedOrders: number;
  share: number | null;
  codes: DiscountCodeReport[];
  topCodes: DiscountCodeReport[];
  days: { date: string; label: string; discount: number; orders: number }[];
};

type CancelledReasonSummary = { reason: string; orders: number; amount: number };
type CancelledSummary = {
  cancelledOrders: number;
  totalOrders: number;
  rate: number | null;
  totalAmount: number;
  reasons: CancelledReasonSummary[];
};

type WholesaleBakerySummary = { slug: string; name: string; sales: number; orders: number; quantity: number };
type WholesaleTopProduct = { name: string; quantity: number; sales: number };
type WholesaleTopBuyer = { businessName: string; phone: string; orders: number; revenue: number };
type WholesaleDailyPoint = { date: string; label: string; sales: number; orders: number };
type WholesaleSummary = {
  totalOrders: number;
  totalSales: number;
  unpaidOrders: number;
  unpaidBalance: number;
  bakerySales: WholesaleBakerySummary[];
  topProducts: WholesaleTopProduct[];
  topBuyers: WholesaleTopBuyer[];
  daily: WholesaleDailyPoint[];
};

const EMPTY_WHOLESALE: WholesaleSummary = {
  totalOrders: 0,
  totalSales: 0,
  unpaidOrders: 0,
  unpaidBalance: 0,
  bakerySales: [],
  topProducts: [],
  topBuyers: [],
  daily: []
};

async function fetchWholesaleReport(
  supabase: DbClient,
  fromDateString: string,
  toDateString: string
): Promise<WholesaleSummary> {
  type WholesaleOrderRow = {
    id: string;
    business_name: string;
    contact_phone: string;
    delivery_date: string;
    status: string;
    total: number;
    payment_status: string;
  };
  type WholesaleItemRow = {
    order_id: string;
    bakery_slug: string;
    bakery_name: string;
    product_name: string;
    quantity: number;
    line_total: number;
  };

  const PAGE = 1000;
  const orderRows: WholesaleOrderRow[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("b2b_orders")
      .select("id, business_name, contact_phone, delivery_date, status, total, payment_status")
      .gte("delivery_date", fromDateString)
      .lte("delivery_date", toDateString)
      .order("delivery_date", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      if (/does not exist|column .* does not exist/i.test(error.message ?? "")) return EMPTY_WHOLESALE;
      throw new Error("گزارش عمده‌فروشی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    const page = (data ?? []) as WholesaleOrderRow[];
    orderRows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= MAX_ORDERS) break;
  }

  const activeOrders = orderRows.filter((order) => !["cancelled", "rejected"].includes(order.status));
  if (!activeOrders.length) return EMPTY_WHOLESALE;

  let totalSales = 0;
  let unpaidOrders = 0;
  let unpaidBalance = 0;
  const perBakery = new Map<string, { name: string; sales: number; orders: number; quantity: number }>();
  const perBuyer = new Map<string, { businessName: string; phone: string; orders: number; revenue: number }>();
  const perDay = new Map<string, { sales: number; orders: number }>();

  for (const order of activeOrders) {
    const amount = Number(order.total) || 0;
    totalSales += amount;
    if (order.payment_status !== "paid") {
      unpaidOrders += 1;
      unpaidBalance += amount;
    }

    const buyerKey = `${order.business_name}|${order.contact_phone}`;
    const buyer = perBuyer.get(buyerKey) ?? {
      businessName: order.business_name || "خریدار عمده",
      phone: order.contact_phone || "",
      orders: 0,
      revenue: 0
    };
    buyer.orders += 1;
    buyer.revenue += amount;
    perBuyer.set(buyerKey, buyer);

    const day = perDay.get(order.delivery_date) ?? { sales: 0, orders: 0 };
    day.sales += amount;
    day.orders += 1;
    perDay.set(order.delivery_date, day);
  }

  const itemsByOrder = new Map<string, WholesaleItemRow[]>();
  for (const group of chunks(activeOrders.map((order) => order.id), 100)) {
    const { data, error } = await supabase
      .from("b2b_order_items")
      .select("order_id, bakery_slug, bakery_name, product_name, quantity, line_total")
      .in("order_id", group);
    if (error) {
      if (/does not exist/i.test(error.message ?? "")) return EMPTY_WHOLESALE;
      throw new Error("اقلام سفارش‌های عمده بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    for (const item of (data ?? []) as WholesaleItemRow[]) {
      const current = itemsByOrder.get(item.order_id) ?? [];
      current.push(item);
      itemsByOrder.set(item.order_id, current);
    }
  }

  const perProduct = new Map<string, WholesaleTopProduct>();
  for (const order of activeOrders) {
    for (const item of itemsByOrder.get(order.id) ?? []) {
      const sales = Number(item.line_total) || 0;
      const quantity = Number(item.quantity) || 0;
      const bakery = perBakery.get(item.bakery_slug) ?? {
        name: item.bakery_name,
        sales: 0,
        orders: 0,
        quantity: 0
      };
      bakery.name = item.bakery_name || bakery.name;
      bakery.sales += sales;
      bakery.quantity += quantity;
      perBakery.set(item.bakery_slug, bakery);

      const productKey = `${item.product_name}|${item.bakery_slug}`;
      const product = perProduct.get(productKey) ?? { name: item.product_name, quantity: 0, sales: 0 };
      product.quantity += quantity;
      product.sales += sales;
      perProduct.set(productKey, product);
    }
  }
  const orderCountsByBakery = new Map<string, Set<string>>();
  for (const [orderId, rows] of itemsByOrder) {
    for (const row of rows) {
      const set = orderCountsByBakery.get(row.bakery_slug) ?? new Set<string>();
      set.add(orderId);
      orderCountsByBakery.set(row.bakery_slug, set);
    }
  }
  for (const [slug, bakery] of perBakery) {
    bakery.orders = orderCountsByBakery.get(slug)?.size ?? 0;
  }

  return {
    totalOrders: activeOrders.length,
    totalSales,
    unpaidOrders,
    unpaidBalance,
    bakerySales: [...perBakery.entries()]
      .map(([slug, bakery]) => ({ slug, ...bakery }))
      .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name, "fa")),
    topProducts: [...perProduct.values()]
      .sort((a, b) => b.sales - a.sales || b.quantity - a.quantity || a.name.localeCompare(b.name, "fa"))
      .slice(0, 8),
    topBuyers: [...perBuyer.values()]
      .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders || a.businessName.localeCompare(b.businessName, "fa"))
      .slice(0, 8)
      .map((buyer) => ({ ...buyer, phone: maskPhone(buyer.phone) })),
    daily: [...perDay.entries()]
      .map(([date, value]) => ({
        date,
        label: formatJalali(new Date(`${date}T12:00:00Z`)),
        sales: value.sales,
        orders: value.orders
      }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  };
}

type WasteFlourProduct = { productId: string; name: string; pieces: number; value: number };
type WasteFlourReason = { reason: string; pieces: number; value: number };
type WasteFlourSummary = {
  flourSacks: number;
  flourWeightKg: number;
  wastePieces: number;
  wasteValue: number;
  wasteShare: number | null;
  wasteWeightComplete: boolean;
  wasteProducts: WasteFlourProduct[];
  wasteReasons: WasteFlourReason[];
};

const EMPTY_WASTE_FLOUR: WasteFlourSummary = {
  flourSacks: 0,
  flourWeightKg: 0,
  wastePieces: 0,
  wasteValue: 0,
  wasteShare: null,
  wasteWeightComplete: true,
  wasteProducts: [],
  wasteReasons: []
};

type PrepTimeStageSummary = { orders: number; averageMinutes: number | null };
type PrepTimeBreakdownRow = {
  key: string;
  label: string;
  orders: number;
  confirm: PrepTimeStageSummary;
  ready: PrepTimeStageSummary;
  deliver: PrepTimeStageSummary;
  total: PrepTimeStageSummary;
};
type PrepTimeSummary = {
  measuredOrders: number;
  confirm: PrepTimeStageSummary;
  ready: PrepTimeStageSummary;
  deliver: PrepTimeStageSummary;
  total: PrepTimeStageSummary;
  methods: PrepTimeBreakdownRow[];
  worstDay: PrepTimeBreakdownRow | null;
  days: PrepTimeBreakdownRow[];
};

const EMPTY_PREP_TIME: PrepTimeSummary = {
  measuredOrders: 0,
  confirm: { orders: 0, averageMinutes: null },
  ready: { orders: 0, averageMinutes: null },
  deliver: { orders: 0, averageMinutes: null },
  total: { orders: 0, averageMinutes: null },
  methods: [],
  worstDay: null,
  days: []
};

function roundScore(value: number): number {
  return Math.round(value * 10) / 10;
}

function orderSourceOf(order: ReportOrder): ReportOrderSource {
  if (order.source === "subscription" || order.subscription_id) return "subscription";
  if (order.source === "phone") return "phone";
  return "web";
}

function gregorianDateString(parts: JalaliDateParts): string {
  const { gy, gm, gd } = toGregorian(parts.year, parts.month, parts.day);
  return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

/** آمار اشتراک نان در بازه: اشتراک‌های ثبت‌شده به تفکیک وضعیت و پیش‌نویس‌های همان روزها. */
async function fetchSubscriptionSummary(
  supabase: DbClient,
  toExclusive: number,
  fromDate: JalaliDateParts,
  toDate: JalaliDateParts
): Promise<SubscriptionSummary> {
  const toIso = new Date(toExclusive).toISOString();
  const [activeResult, pausedResult, cancelledResult] = await Promise.all([
    supabase.from("bread_subscriptions").select("id", { count: "exact", head: true }).eq("status", "active").lt("created_at", toIso),
    supabase.from("bread_subscriptions").select("id", { count: "exact", head: true }).eq("status", "paused").lt("created_at", toIso),
    supabase.from("bread_subscriptions").select("id", { count: "exact", head: true }).eq("status", "cancelled").lt("created_at", toIso).lt("cancelled_at", toIso)
  ]);
  if (activeResult.error || pausedResult.error || cancelledResult.error) {
    throw new Error("گزارش اشتراک نان بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
  }

  const fromDateString = gregorianDateString(fromDate);
  const toDateString = gregorianDateString(toDate);
  const PAGE = 1000;
  const draftRows: { status: string; order_id: string | null }[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("bread_subscription_drafts")
      .select("status, order_id")
      .gte("delivery_date", fromDateString)
      .lte("delivery_date", toDateString)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error("گزارش اشتراک نان بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    const page = (data ?? []) as { status: string; order_id: string | null }[];
    draftRows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد پیش‌نویس‌های اشتراک در این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  }

  let draftsBuilt = 0;
  let weeksConfirmed = 0;
  let weeksSkipped = 0;
  const draftOrderIds = new Set<string>();
  for (const draft of draftRows) {
    if (draft.status === "skipped") {
      weeksSkipped += 1;
      continue;
    }
    draftsBuilt += 1;
    if (draft.status === "ordered") weeksConfirmed += 1;
    if (draft.order_id) draftOrderIds.add(draft.order_id);
  }

  let paidOrders = 0;
  for (const group of chunks([...draftOrderIds], 100)) {
    const { data, error } = await supabase.from("orders").select("id, payment_status").in("id", group);
    if (error) throw new Error("گزارش اشتراک نان بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    for (const order of (data ?? []) as { id: string; payment_status: string }[]) {
      if (order.payment_status === "paid") paidOrders += 1;
    }
  }

  return {
    active: activeResult.count ?? 0,
    paused: pausedResult.count ?? 0,
    cancelled: cancelledResult.count ?? 0,
    draftsBuilt,
    weeksConfirmed,
    weeksSkipped,
    paidOrders,
    conversionRate: draftsBuilt > 0 ? Math.round((paidOrders / draftsBuilt) * 100) : null
  };
}

/**
 * تقاضای ازدست‌رفته: درخواست‌های «خبرم کن» برای نان‌های ناموجود در روزهای بازه.
 * شمارش به تفکیک محصول و روز، با جدا کردن درخواست‌های خبر داده‌شده از در انتظار.
 */
async function fetchLostDemand(
  supabase: DbClient,
  fromDate: JalaliDateParts,
  toDate: JalaliDateParts
): Promise<LostDemandSummary> {
  const fromDateString = gregorianDateString(fromDate);
  const toDateString = gregorianDateString(toDate);
  type WaitRow = { id: string; product_id: string | null; wait_date: string; notified_at: string | null };
  const rows: WaitRow[] = [];
  const PAGE = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("product_wait_requests")
      .select("id, product_id, wait_date, notified_at")
      .gte("wait_date", fromDateString)
      .lte("wait_date", toDateString)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      // اگر جدول درخواست‌های انتظار در دسترس نباشد، گزارش کلی نباید از کار بیفتد.
      if (/does not exist/i.test(error.message ?? "")) return EMPTY_LOST_DEMAND;
      throw new Error("گزارش تقاضای ازدست‌رفته بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    const page = (data ?? []) as WaitRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد درخواست‌های انتظار در این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  }
  if (!rows.length) return EMPTY_LOST_DEMAND;

  const productIds = [...new Set(rows.map((row) => row.product_id).filter((id): id is string => Boolean(id)))];
  const productNames = new Map<string, string>();
  for (const group of chunks(productIds, 500)) {
    const { data, error } = await supabase.from("products").select("id, name").in("id", group);
    if (error) throw new Error("نام محصولات گزارش تقاضای ازدست‌رفته بارگذاری نشد.");
    for (const product of (data ?? []) as { id: string; name: string }[]) productNames.set(product.id, product.name);
  }

  let total = 0;
  let notified = 0;
  let waiting = 0;
  const perProduct = new Map<string, LostDemandProduct>();
  const perDay = new Map<string, LostDemandDay>();
  for (const row of rows) {
    const isNotified = Boolean(row.notified_at);
    const productKey = row.product_id ?? "unknown";
    const product = perProduct.get(productKey) ?? {
      productId: productKey,
      name: row.product_id ? productNames.get(row.product_id) ?? "نان حذف‌شده" : "نان حذف‌شده",
      total: 0,
      notified: 0,
      waiting: 0
    };
    product.total += 1;
    if (isNotified) product.notified += 1;
    else product.waiting += 1;
    perProduct.set(productKey, product);

    const dayKey = String(row.wait_date ?? "").slice(0, 10);
    if (dayKey) {
      const day = perDay.get(dayKey) ?? {
        date: dayKey,
        label: formatJalali(new Date(`${dayKey}T12:00:00Z`)),
        total: 0,
        notified: 0,
        waiting: 0
      };
      day.total += 1;
      if (isNotified) day.notified += 1;
      else day.waiting += 1;
      perDay.set(dayKey, day);
    }

    total += 1;
    if (isNotified) notified += 1;
    else waiting += 1;
  }

  return {
    total,
    notified,
    waiting,
    topProducts: [...perProduct.values()]
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "fa"))
      .slice(0, 8),
    days: [...perDay.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  };
}

/**
 * کیفیت نان: از کنترل‌های روزانهٔ ثبت‌شده در روزهای بازه، میانگین هر محصول،
 * تعداد کنترل‌ها، بهترین و ضعیف‌ترین محصول و روند میانگین روزانه.
 */
async function fetchQualitySummary(
  supabase: DbClient,
  fromDate: JalaliDateParts,
  toDate: JalaliDateParts
): Promise<QualitySummary> {
  const fromDateString = gregorianDateString(fromDate);
  const toDateString = gregorianDateString(toDate);
  type QualityRow = {
    product_id: string | null;
    check_date: string;
    bake_score: number;
    salt_score: number;
    texture_score: number;
    weight_score: number;
  };
  const rows: QualityRow[] = [];
  const PAGE = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("bread_quality_checks")
      .select("product_id, check_date, bake_score, salt_score, texture_score, weight_score")
      .gte("check_date", fromDateString)
      .lte("check_date", toDateString)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      // اگر جدول کنترل کیفیت هنوز ساخته نشده باشد، گزارش کلی نباید از کار بیفتد.
      if (/does not exist/i.test(error.message ?? "")) return EMPTY_QUALITY;
      throw new Error("گزارش کیفیت نان بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    const page = (data ?? []) as QualityRow[];
    rows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد کنترل‌های کیفیت در این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  }
  if (!rows.length) return EMPTY_QUALITY;

  const productIds = [...new Set(rows.map((row) => row.product_id).filter((id): id is string => Boolean(id)))];
  const productNames = new Map<string, string>();
  for (const group of chunks(productIds, 500)) {
    const { data, error } = await supabase.from("products").select("id, name").in("id", group);
    if (error) throw new Error("نام محصولات گزارش کیفیت نان بارگذاری نشد.");
    for (const product of (data ?? []) as { id: string; name: string }[]) productNames.set(product.id, product.name);
  }

  const perProduct = new Map<string, { productId: string; name: string; checks: number; total: number }>();
  const perDay = new Map<string, { date: string; label: string; checks: number; total: number }>();
  let totalChecks = 0;
  let totalScore = 0;

  for (const row of rows) {
    const score =
      (Number(row.bake_score) || 0) +
      (Number(row.salt_score) || 0) +
      (Number(row.texture_score) || 0) +
      (Number(row.weight_score) || 0);

    const productKey = row.product_id ?? "unknown";
    const product = perProduct.get(productKey) ?? {
      productId: productKey,
      name: row.product_id ? productNames.get(row.product_id) ?? "نان حذف‌شده" : "نان حذف‌شده",
      checks: 0,
      total: 0
    };
    product.checks += 1;
    product.total += score;
    perProduct.set(productKey, product);

    const dayKey = String(row.check_date ?? "").slice(0, 10);
    if (dayKey) {
      const day = perDay.get(dayKey) ?? {
        date: dayKey,
        label: formatJalali(new Date(`${dayKey}T12:00:00Z`)),
        checks: 0,
        total: 0
      };
      day.checks += 1;
      day.total += score;
      perDay.set(dayKey, day);
    }

    totalChecks += 1;
    totalScore += score;
  }

  const products: QualityProductSummary[] = [...perProduct.values()]
    .map((product) => ({
      productId: product.productId,
      name: product.name,
      checks: product.checks,
      average: roundScore(product.total / (product.checks * 4))
    }))
    .sort((a, b) => b.average - a.average || b.checks - a.checks || a.name.localeCompare(b.name, "fa"));

  const days: QualityDaySummary[] = [...perDay.values()]
    .map((day) => ({
      date: day.date,
      label: day.label,
      checks: day.checks,
      average: roundScore(day.total / (day.checks * 4))
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    totalChecks,
    overallAverage: roundScore(totalScore / (totalChecks * 4)),
    products,
    bestProduct: products[0] ?? null,
    weakestProduct: products[products.length - 1] ?? null,
    days
  };
}

/**
 * زمان آماده‌سازی سفارش: از تاریخچهٔ وضعیت سفارش‌ها، میانگین زمان ثبت → تأیید،
 * تأیید → آماده و آماده → تحویل فقط برای سفارش‌هایی حساب می‌شود که هر دو زمان
 * را دارند؛ تعداد، میانگین کل (ثبت تا تحویل)، تفکیک حضوری و پیک، بدترین روز و
 * روند روزانه. سفارش‌هایی که هر سه مرحله را دارند در میانگین کل می‌آیند.
 */
async function fetchPrepTimeSummary(supabase: DbClient, orders: ReportOrder[]): Promise<PrepTimeSummary> {
  const orderIds = orders.map((order) => order.id);
  if (!orderIds.length) return EMPTY_PREP_TIME;

  type HistoryRow = { order_id: string; to_status: string; created_at: string };
  type StatusKey = "new" | "confirmed" | "ready" | "delivered";
  const stageStatuses: StatusKey[] = ["new", "confirmed", "ready", "delivered"];
  const historyRows: HistoryRow[] = [];
  const groups = chunks(orderIds, 100);
  for (let offset = 0; offset < groups.length; offset += 5) {
    const pageGroups = groups.slice(offset, offset + 5);
    const pages = await Promise.all(pageGroups.map(async (group) => {
      let from = 0;
      const rows: HistoryRow[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("order_status_history")
          .select("order_id, to_status, created_at")
          .in("order_id", group)
          .in("to_status", stageStatuses)
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw new Error("تاریخچهٔ وضعیت سفارش‌ها برای گزارش زمان آماده‌سازی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
        const page = (data ?? []) as HistoryRow[];
        rows.push(...page);
        if (page.length < 1000) break;
        from += 1000;
      }
      return rows;
    }));
    for (const page of pages) historyRows.push(...page);
  }

  /* اولین زمان رسیدن هر سفارش به هر وضعیت؛ ردیف‌های تکراری تغییر زمان تحویل نادیده گرفته می‌شوند */
  const timesByOrder = new Map<string, Partial<Record<StatusKey, number>>>();
  for (const row of historyRows) {
    const status = String(row.to_status ?? "") as StatusKey;
    if (!stageStatuses.includes(status)) continue;
    const at = new Date(row.created_at).getTime();
    if (!Number.isFinite(at)) continue;
    const entry = timesByOrder.get(row.order_id) ?? {};
    const current = entry[status];
    if (current === undefined || at < current) entry[status] = at;
    timesByOrder.set(row.order_id, entry);
  }

  type PrepTimeBucket = {
    orders: number;
    confirm: { total: number; count: number };
    ready: { total: number; count: number };
    deliver: { total: number; count: number };
    cycle: { total: number; count: number };
  };
  const emptyBucket = (): PrepTimeBucket => ({
    orders: 0,
    confirm: { total: 0, count: 0 },
    ready: { total: 0, count: 0 },
    deliver: { total: 0, count: 0 },
    cycle: { total: 0, count: 0 }
  });
  const addToBucket = (
    bucket: PrepTimeBucket,
    sample: { confirm: number | null; ready: number | null; deliver: number | null; cycle: number | null }
  ) => {
    bucket.orders += 1;
    if (sample.confirm !== null) {
      bucket.confirm.total += sample.confirm;
      bucket.confirm.count += 1;
    }
    if (sample.ready !== null) {
      bucket.ready.total += sample.ready;
      bucket.ready.count += 1;
    }
    if (sample.deliver !== null) {
      bucket.deliver.total += sample.deliver;
      bucket.deliver.count += 1;
    }
    if (sample.cycle !== null) {
      bucket.cycle.total += sample.cycle;
      bucket.cycle.count += 1;
    }
  };

  const overall = emptyBucket();
  const methodBuckets = new Map<string, PrepTimeBucket>([
    ["pickup", emptyBucket()],
    ["courier", emptyBucket()]
  ]);
  const dayBuckets = new Map<string, { label: string; bucket: PrepTimeBucket }>();

  for (const order of orders) {
    const times = timesByOrder.get(order.id);
    if (!times) continue;
    const created = new Date(order.created_at).getTime();
    const registered = times.new ?? created;
    const confirmed = times.confirmed;
    const ready = times.ready;
    const delivered = times.delivered;
    /* هر مرحله فقط وقتی حساب می‌شود که سفارش هر دو زمان آن را داشته باشد */
    const confirmMinutes = confirmed !== undefined && Number.isFinite(registered) && confirmed >= registered
      ? (confirmed - registered) / 60000
      : null;
    const readyMinutes = confirmed !== undefined && ready !== undefined && ready >= confirmed
      ? (ready - confirmed) / 60000
      : null;
    const deliverMinutes = ready !== undefined && delivered !== undefined && delivered >= ready
      ? (delivered - ready) / 60000
      : null;
    const cycleMinutes = delivered !== undefined && Number.isFinite(registered) && delivered >= registered
      ? (delivered - registered) / 60000
      : null;
    if (confirmMinutes === null && readyMinutes === null && deliverMinutes === null) continue;

    const sample = { confirm: confirmMinutes, ready: readyMinutes, deliver: deliverMinutes, cycle: cycleMinutes };
    addToBucket(overall, sample);

    const method = order.delivery_method === "pickup" ? "pickup" : "courier";
    const methodBucket = methodBuckets.get(method) ?? emptyBucket();
    addToBucket(methodBucket, sample);
    methodBuckets.set(method, methodBucket);

    const dayKey = dateKey(new Date(order.created_at));
    const dayEntry = dayBuckets.get(dayKey) ?? {
      label: formatJalali(new Date(`${dayKey}T12:00:00Z`)),
      bucket: emptyBucket()
    };
    addToBucket(dayEntry.bucket, sample);
    dayBuckets.set(dayKey, dayEntry);
  }

  if (overall.orders === 0) return EMPTY_PREP_TIME;

  const stageOf = (pair: { total: number; count: number }): PrepTimeStageSummary => ({
    orders: pair.count,
    averageMinutes: pair.count ? Math.round((pair.total / pair.count) * 10) / 10 : null
  });
  const rowOf = (key: string, label: string, bucket: PrepTimeBucket): PrepTimeBreakdownRow => ({
    key,
    label,
    orders: bucket.orders,
    confirm: stageOf(bucket.confirm),
    ready: stageOf(bucket.ready),
    deliver: stageOf(bucket.deliver),
    total: stageOf(bucket.cycle)
  });

  const methodLabels: Record<string, string> = { pickup: "تحویل حضوری", courier: "ارسال با پیک" };
  const methods = [...methodBuckets.entries()]
    .map(([key, bucket]) => rowOf(key, methodLabels[key] ?? key, bucket))
    .sort((a, b) => b.orders - a.orders || a.key.localeCompare(b.key));

  const days = [...dayBuckets.entries()]
    .map(([date, entry]) => rowOf(date, entry.label, entry.bucket))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  /* بدترین روز: بیشترین میانگین ثبت تا تحویل میان روزهایی که سفارش کامل دارند */
  const worstDay = days
    .filter((day) => day.total.averageMinutes !== null)
    .sort((a, b) =>
      (b.total.averageMinutes ?? 0) - (a.total.averageMinutes ?? 0) ||
      b.total.orders - a.total.orders ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
    )[0] ?? null;

  return {
    measuredOrders: overall.orders,
    confirm: stageOf(overall.confirm),
    ready: stageOf(overall.ready),
    deliver: stageOf(overall.deliver),
    total: stageOf(overall.cycle),
    methods,
    worstDay,
    days
  };
}

/**
 * ضایعات و آرد: تحویل‌های آرد و ضایعات ثبت‌شده در روزهای بازه.
 * تعداد کیسه و وزن کل آرد، تعداد و برآورد تومانی ضایعات، سهم وزنی ضایعات از
 * آرد تحویلی (اگر وزن همهٔ محصولات ضایعاتی ثبت شده باشد) و تفکیک ضایعات به
 * تفکیک محصول و دلیل.
 */
async function fetchWasteFlourSummary(
  supabase: DbClient,
  fromDate: JalaliDateParts,
  toDate: JalaliDateParts
): Promise<WasteFlourSummary> {
  const fromDateString = gregorianDateString(fromDate);
  const toDateString = gregorianDateString(toDate);
  type WasteRow = {
    id: string;
    product_id: string | null;
    quantity: number;
    reason: string | null;
    unit_price: number | null;
  };
  type FlourRow = { id: string; sack_count: number; weight_per_sack: number };
  const PAGE = 1000;

  const wasteRows: WasteRow[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("bread_waste_entries")
      .select("id, product_id, quantity, reason, unit_price")
      .gte("waste_date", fromDateString)
      .lte("waste_date", toDateString)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      // اگر جدول ضایعات در دسترس نباشد، گزارش کلی نباید از کار بیفتد.
      if (/does not exist/i.test(error.message ?? "")) break;
      throw new Error("گزارش ضایعات نان بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    const page = (data ?? []) as WasteRow[];
    wasteRows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد ردیف‌های ضایعات در این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  }

  const flourRows: FlourRow[] = [];
  offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("flour_deliveries")
      .select("id, sack_count, weight_per_sack")
      .gte("delivery_date", fromDateString)
      .lte("delivery_date", toDateString)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      // اگر دفتر تحویل آرد در دسترس نباشد، گزارش کلی نباید از کار بیفتد.
      if (/does not exist/i.test(error.message ?? "")) break;
      throw new Error("گزارش تحویل آرد بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    }
    const page = (data ?? []) as FlourRow[];
    flourRows.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد ردیف‌های تحویل آرد در این بازه زیاد است؛ بازهٔ زمانی کوتاه‌تری انتخاب کنید.");
  }

  if (!wasteRows.length && !flourRows.length) return EMPTY_WASTE_FLOUR;

  const productIds = [...new Set(
    wasteRows
      .map((row) => row.product_id)
      .filter((id): id is string => Boolean(id))
  )];
  const productInfo = new Map<string, { name: string; weightGrams: number | null }>();
  for (const group of chunks(productIds, 500)) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, weight_grams")
      .in("id", group);
    if (error) throw new Error("نام و وزن محصولات گزارش ضایعات بارگذاری نشد.");
    for (const product of (data ?? []) as { id: string; name: string; weight_grams: number | null }[]) {
      productInfo.set(product.id, {
        name: product.name,
        weightGrams: product.weight_grams === null || product.weight_grams === undefined
          ? null
          : Number(product.weight_grams)
      });
    }
  }

  let flourSacks = 0;
  let flourWeightKg = 0;
  for (const row of flourRows) {
    const sackCount = Number(row.sack_count) || 0;
    const weightPerSack = Number(row.weight_per_sack) || 0;
    flourSacks += sackCount;
    flourWeightKg += sackCount * weightPerSack;
  }

  let wastePieces = 0;
  let wasteValue = 0;
  let wasteWeightGrams = 0;
  let wasteWeightComplete = true;
  const perProduct = new Map<string, WasteFlourProduct>();
  const perReason = new Map<string, WasteFlourReason>();

  for (const row of wasteRows) {
    const pieces = Number(row.quantity) || 0;
    if (pieces <= 0) continue;
    const unitPrice = Number(row.unit_price) || 0;
    const value = pieces * unitPrice;
    wastePieces += pieces;
    wasteValue += value;

    const productKey = row.product_id ?? "unknown";
    const info = row.product_id ? productInfo.get(row.product_id) : null;
    const product = perProduct.get(productKey) ?? {
      productId: productKey,
      name: info?.name ?? "نان حذف‌شده",
      pieces: 0,
      value: 0
    };
    product.pieces += pieces;
    product.value += value;
    perProduct.set(productKey, product);

    const weightGrams = info?.weightGrams;
    if (weightGrams !== null && weightGrams !== undefined && weightGrams > 0) {
      wasteWeightGrams += weightGrams * pieces;
    } else {
      wasteWeightComplete = false;
    }

    const reasonKey = (row.reason ?? "").trim() || "بدون دلیل ثبت‌شده";
    const reason = perReason.get(reasonKey) ?? { reason: reasonKey, pieces: 0, value: 0 };
    reason.pieces += pieces;
    reason.value += value;
    perReason.set(reasonKey, reason);
  }

  const wasteWeightKg = wasteWeightGrams / 1000;
  const wasteShare = flourWeightKg > 0 && wasteWeightGrams > 0 && wasteWeightComplete
    ? Math.round((wasteWeightKg / flourWeightKg) * 1000) / 10
    : null;

  return {
    flourSacks,
    flourWeightKg,
    wastePieces,
    wasteValue,
    wasteShare,
    wasteWeightComplete,
    wasteProducts: [...perProduct.values()].sort(
      (a, b) => b.pieces - a.pieces || b.value - a.value || a.name.localeCompare(b.name, "fa")
    ),
    wasteReasons: [...perReason.values()].sort(
      (a, b) => b.pieces - a.pieces || b.value - a.value || a.reason.localeCompare(b.reason, "fa")
    )
  };
}

type CustomerCohortGroup = {
  orders: number;
  paidOrders: number;
  revenue: number;
  averageOrderValue: number;
};

type NewCustomerReportRow = {
  name: string;
  phone: string;
  firstOrderDate: string;
  firstOrderAt: string;
};

type NewReturningSummary = {
  totalOrders: number;
  newOrders: number;
  returningOrders: number;
  newShare: number | null;
  returningShare: number | null;
  newGroup: CustomerCohortGroup;
  returningGroup: CustomerCohortGroup;
  newCustomers: NewCustomerReportRow[];
  returnRate: {
    previousMonthLabel: string;
    currentMonthLabel: string;
    previousCustomers: number;
    returningCustomers: number;
    rate: number | null;
  };
};

function emptyGroup(): CustomerCohortGroup {
  return { orders: 0, paidOrders: 0, revenue: 0, averageOrderValue: 0 };
}

function customerKeyOf(row: { id?: string | null; customer_id?: string | null; customer_phone?: string | null }): string {
  if (row.customer_id) return `id:${row.customer_id}`;
  const phone = String(row.customer_phone ?? "").replace(/\D/g, "");
  if (phone) return `phone:${phone}`;
  return `order:${row.id ?? ""}`;
}

function jalaliMonthLabel(year: number, month: number): string {
  return `${jalaliMonths[month - 1] ?? "ماه"} ${year.toLocaleString("fa-IR")}`;
}

function previousJalaliMonth(year: number, month: number): { year: number; month: number } {
  return month <= 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

function nextJalaliMonth(year: number, month: number): { year: number; month: number } {
  return month >= 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

/** شمارهٔ مشتریانِ دارای سفارش غیرلغوشده در یک بازهٔ زمانی (برای نرخ بازگشت و سابقه) */
async function fetchCustomerKeySet(
  supabase: DbClient,
  startIso: string,
  endIso?: string
): Promise<Set<string>> {
  type KeyRow = { id: string; customer_id: string | null; customer_phone: string | null };
  const keys = new Set<string>();
  const PAGE = 1000;
  const MAX_COHORT_ROWS = 50000;
  let offset = 0;
  while (offset < MAX_COHORT_ROWS) {
    let query = supabase
      .from("orders")
      .select("id, customer_id, customer_phone")
      .neq("status", "cancelled")
      .gte("created_at", startIso)
      .order("id", { ascending: true });
    if (endIso) query = query.lt("created_at", endIso);
    const { data, error } = await query.range(offset, offset + PAGE - 1);
    if (error) throw new Error("سابقهٔ مشتریان برای گزارش جدید و بازگشتی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    const page = (data ?? []) as KeyRow[];
    for (const row of page) keys.add(customerKeyOf(row));
    if (page.length < PAGE) break;
    offset += PAGE;
  }
  return keys;
}

/**
 * مشتریان جدید و بازگشتی: سفارش‌های اول مشتریانی که اولین سفارششان در همین بازه
 * است در برابر سفارش‌های مشتریان بازگشتی؛ درآمد و میانگین ارزش هر گروه، نرخ
 * بازگشت مشتریان ماه قبل به ماه جاری (ماه پایان بازه) و ۱۰ مشتری جدید بازه.
 */
async function fetchNewReturningSummary(
  supabase: DbClient,
  orders: ReportOrder[],
  from: number,
  toDate: JalaliDateParts
): Promise<NewReturningSummary> {
  const currentMonth = { year: toDate.year, month: toDate.month };
  const previousMonth = previousJalaliMonth(currentMonth.year, currentMonth.month);
  const nextMonth = nextJalaliMonth(currentMonth.year, currentMonth.month);
  const previousMonthStart = startOfTehranDay({ year: previousMonth.year, month: previousMonth.month, day: 1 });
  const currentMonthStart = startOfTehranDay({ year: currentMonth.year, month: currentMonth.month, day: 1 });
  const currentMonthEnd = startOfTehranDay({ year: nextMonth.year, month: nextMonth.month, day: 1 });
  const previousMonthLabel = jalaliMonthLabel(previousMonth.year, previousMonth.month);
  const currentMonthLabel = jalaliMonthLabel(currentMonth.year, currentMonth.month);

  const [priorKeys, previousMonthKeys, currentMonthKeys] = await Promise.all([
    fetchCustomerKeySet(supabase, new Date(0).toISOString(), new Date(from).toISOString()),
    fetchCustomerKeySet(supabase, new Date(previousMonthStart).toISOString(), new Date(currentMonthStart).toISOString()),
    fetchCustomerKeySet(supabase, new Date(currentMonthStart).toISOString(), new Date(currentMonthEnd).toISOString())
  ]);

  const newGroup = emptyGroup();
  const returningGroup = emptyGroup();
  const newCustomers = new Map<string, NewCustomerReportRow>();
  const seenInRange = new Set<string>();
  const chronological = [...orders].sort((a, b) =>
    a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id.localeCompare(b.id)
  );

  for (const order of chronological) {
    const key = customerKeyOf(order);
    const firstOrder = !priorKeys.has(key) && !seenInRange.has(key);
    const group = firstOrder ? newGroup : returningGroup;
    group.orders += 1;
    if (order.payment_status === "paid") {
      group.paidOrders += 1;
      group.revenue += Number(order.total || 0);
    }
    if (firstOrder && !newCustomers.has(key)) {
      const created = new Date(order.created_at);
      newCustomers.set(key, {
        name: order.customer_name || "مشتری",
        phone: maskPhone(order.customer_phone || ""),
        firstOrderDate: formatJalali(created, true),
        firstOrderAt: created.toISOString()
      });
    }
    seenInRange.add(key);
  }

  newGroup.averageOrderValue = newGroup.paidOrders ? Math.round(newGroup.revenue / newGroup.paidOrders) : 0;
  returningGroup.averageOrderValue = returningGroup.paidOrders
    ? Math.round(returningGroup.revenue / returningGroup.paidOrders)
    : 0;

  const totalOrders = orders.length;
  const returningCustomers = [...previousMonthKeys].filter((key) => currentMonthKeys.has(key)).length;
  return {
    totalOrders,
    newOrders: newGroup.orders,
    returningOrders: returningGroup.orders,
    newShare: totalOrders ? Math.round((newGroup.orders / totalOrders) * 100) : null,
    returningShare: totalOrders ? Math.round((returningGroup.orders / totalOrders) * 100) : null,
    newGroup,
    returningGroup,
    newCustomers: [...newCustomers.values()]
      .sort((a, b) =>
        a.firstOrderAt < b.firstOrderAt ? 1 : a.firstOrderAt > b.firstOrderAt ? -1 : a.name.localeCompare(b.name, "fa")
      )
      .slice(0, 10),
    returnRate: {
      previousMonthLabel,
      currentMonthLabel,
      previousCustomers: previousMonthKeys.size,
      returningCustomers,
      rate: previousMonthKeys.size ? Math.round((returningCustomers / previousMonthKeys.size) * 100) : null
    }
  };
}

type PosSalesSummary = {
  orders: number;
  revenue: number;
  voidedOrders: number;
  voidedAmount: number;
  discount: number;
  averageOrderValue: number;
  paymentMethods: { method: string; orders: number; revenue: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  days: { date: string; label: string; orders: number; revenue: number }[];
};

type CourierReportRow = {
  courierId: string;
  name: string;
  deliveries: number;
  avgReadyToPicked: number | null;
  avgPickedToDelivered: number | null;
  onTime: number;
  late: number;
  failed: number;
  cashCollected: number;
  handovers: number;
  handoverAmount: number;
  pendingHandoverAmount: number;
};

type CourierSummary = {
  deliveries: number;
  failed: number;
  onTime: number;
  late: number;
  cashCollected: number;
  handovers: number;
  handoverAmount: number;
  pendingHandovers: number;
  pendingHandoverAmount: number;
  topCourier: CourierReportRow | null;
  couriers: CourierReportRow[];
  days: { date: string; label: string; deliveries: number; failed: number }[];
};

/** پایان بازهٔ تحویل بر حسب ساعت تهران برای سنجش تحویل به‌موقع */
function slotEndHour(slot: string | null | undefined): number | null {
  const value = String(slot ?? "");
  if (value.includes("صبح")) return 11;
  if (value.includes("ظهر")) return 16;
  if (value.includes("عصر")) return 21;
  return null;
}

function tehranTimeParts(date: Date): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = Number(values.hour) % 24;
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: hour * 60 + (Number(values.minute) || 0)
  };
}

/**
 * گزارش عملکرد پیک‌ها: تعداد تحویل هر پیک، میانگین آماده→برداشتن و
 * برداشتن→تحویل، تحویل به‌موقع/دیر، تحویل ناموفق، نقد دریافت‌شده و تسویه با
 * صندوق، بهترین پیک و روند روزانه.
 */
async function fetchCourierSummary(
  supabase: DbClient,
  orders: ReportOrder[],
  from: number,
  toExclusive: number
): Promise<CourierSummary> {
  const empty: CourierSummary = {
    deliveries: 0,
    failed: 0,
    onTime: 0,
    late: 0,
    cashCollected: 0,
    handovers: 0,
    handoverAmount: 0,
    pendingHandovers: 0,
    pendingHandoverAmount: 0,
    topCourier: null,
    couriers: [],
    days: []
  };
  const courierOrders = orders.filter((order) => order.delivery_method === "courier");
  if (!courierOrders.length) return empty;

  const courierIds = [...new Set(courierOrders.map((order) => order.delivery_person_id).filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  for (const group of chunks(courierIds, 500)) {
    const { data, error } = await supabase.from("delivery_persons").select("id, full_name").in("id", group);
    if (error) continue;
    for (const row of (data ?? []) as { id: string; full_name: string }[]) names.set(String(row.id), String(row.full_name ?? ""));
  }

  /* زمان رسیدن به وضعیت «آمادهٔ تحویل» برای محاسبهٔ آماده→برداشتن */
  const readyAt = new Map<string, number>();
  const pickedIds = courierOrders.filter((order) => order.courier_picked_at).map((order) => order.id);
  for (let index = 0; index < pickedIds.length; index += 100) {
    const group = pickedIds.slice(index, index + 100);
    const { data, error } = await supabase
      .from("order_status_history")
      .select("order_id, created_at")
      .in("order_id", group)
      .eq("to_status", "ready");
    if (error) continue;
    for (const row of (data ?? []) as { order_id: string; created_at: string }[]) {
      const stamp = new Date(row.created_at).getTime();
      if (!Number.isFinite(stamp)) continue;
      const current = readyAt.get(String(row.order_id));
      if (current === undefined || stamp < current) readyAt.set(String(row.order_id), stamp);
    }
  }

  type HandoverRow = { courier_id: string; amount: number; status: string };
  const handoverRows: HandoverRow[] = [];
  try {
    const { data, error } = await supabase
      .from("courier_cash_handovers")
      .select("courier_id, amount, status")
      .gte("created_at", new Date(from).toISOString())
      .lt("created_at", new Date(toExclusive).toISOString());
    if (!error && Array.isArray(data)) handoverRows.push(...((data ?? []) as HandoverRow[]));
  } catch {
    /* اگر جدول تحویل نقد هنوز ساخته نشده باشد، گزارش پیک بدون آن می‌آید. */
  }

  type Bucket = {
    deliveries: number;
    readyToPicked: { total: number; count: number };
    pickedToDelivered: { total: number; count: number };
    onTime: number;
    late: number;
    failed: number;
    cashCollected: number;
    handovers: number;
    handoverAmount: number;
    pendingHandoverAmount: number;
  };
  const emptyBucket = (): Bucket => ({
    deliveries: 0,
    readyToPicked: { total: 0, count: 0 },
    pickedToDelivered: { total: 0, count: 0 },
    onTime: 0,
    late: 0,
    failed: 0,
    cashCollected: 0,
    handovers: 0,
    handoverAmount: 0,
    pendingHandoverAmount: 0
  });
  const perCourier = new Map<string, Bucket>();
  const daily = new Map<string, { deliveries: number; failed: number }>();
  const totals = emptyBucket();
  let pendingHandovers = 0;

  for (const order of courierOrders) {
    const courierId = order.delivery_person_id ? String(order.delivery_person_id) : "";
    if (!courierId) continue;
    const bucket = perCourier.get(courierId) ?? emptyBucket();
    const deliveredStamp = order.status === "delivered"
      ? order.courier_delivered_at ?? order.delivered_at ?? null
      : null;

    if (deliveredStamp) {
      bucket.deliveries += 1;
      totals.deliveries += 1;
      const delivered = new Date(String(deliveredStamp));
      const deliveredParts = tehranTimeParts(delivered);
      const day = daily.get(deliveredParts.date) ?? { deliveries: 0, failed: 0 };
      day.deliveries += 1;
      daily.set(deliveredParts.date, day);

      const pickedStamp = order.courier_picked_at ? new Date(String(order.courier_picked_at)).getTime() : NaN;
      if (Number.isFinite(pickedStamp)) {
        const readyStamp = readyAt.get(order.id);
        if (readyStamp !== undefined && pickedStamp >= readyStamp) {
          bucket.readyToPicked.total += (pickedStamp - readyStamp) / 60000;
          bucket.readyToPicked.count += 1;
        }
        if (delivered.getTime() >= pickedStamp) {
          bucket.pickedToDelivered.total += (delivered.getTime() - pickedStamp) / 60000;
          bucket.pickedToDelivered.count += 1;
        }
      }

      const endHour = slotEndHour(order.delivery_time_slot);
      if (endHour !== null) {
        const deliveryDate = order.delivery_date ? String(order.delivery_date) : "";
        const lateByDate = Boolean(deliveryDate && deliveredParts.date > deliveryDate);
        const lateByTime = !lateByDate && deliveredParts.minutes > endHour * 60;
        if (lateByDate || lateByTime) {
          bucket.late += 1;
          totals.late += 1;
        } else {
          bucket.onTime += 1;
          totals.onTime += 1;
        }
      }

      if (order.payment_method === "cash_on_delivery" && order.payment_status === "paid") {
        const amount = Number(order.total) || 0;
        bucket.cashCollected += amount;
        totals.cashCollected += amount;
      }
    }

    if (order.delivery_failed_at) {
      const failedStamp = new Date(String(order.delivery_failed_at)).getTime();
      if (Number.isFinite(failedStamp) && failedStamp >= from && failedStamp < toExclusive) {
        bucket.failed += 1;
        totals.failed += 1;
        const failedDay = tehranTimeParts(new Date(failedStamp)).date;
        const day = daily.get(failedDay) ?? { deliveries: 0, failed: 0 };
        day.failed += 1;
        daily.set(failedDay, day);
      }
    }
    perCourier.set(courierId, bucket);
  }

  for (const row of handoverRows) {
    const bucket = perCourier.get(String(row.courier_id));
    const amount = Number(row.amount) || 0;
    totals.handovers += 1;
    totals.handoverAmount += amount;
    if (bucket) {
      bucket.handovers += 1;
      bucket.handoverAmount += amount;
      if (row.status === "pending") bucket.pendingHandoverAmount += amount;
    }
    if (row.status === "pending") {
      pendingHandovers += 1;
      totals.pendingHandoverAmount += amount;
    }
  }

  const couriers: CourierReportRow[] = [...perCourier.entries()]
    .map(([courierId, bucket]) => ({
      courierId,
      name: names.get(courierId) ?? "پیک",
      deliveries: bucket.deliveries,
      avgReadyToPicked: bucket.readyToPicked.count ? Math.round((bucket.readyToPicked.total / bucket.readyToPicked.count) * 10) / 10 : null,
      avgPickedToDelivered: bucket.pickedToDelivered.count ? Math.round((bucket.pickedToDelivered.total / bucket.pickedToDelivered.count) * 10) / 10 : null,
      onTime: bucket.onTime,
      late: bucket.late,
      failed: bucket.failed,
      cashCollected: bucket.cashCollected,
      handovers: bucket.handovers,
      handoverAmount: bucket.handoverAmount,
      pendingHandoverAmount: bucket.pendingHandoverAmount
    }))
    .sort((a, b) => b.deliveries - a.deliveries || a.name.localeCompare(b.name, "fa"));

  const days = [...daily.entries()]
    .map(([date, value]) => ({
      date,
      label: formatJalali(new Date(`${date}T12:00:00Z`)),
      deliveries: value.deliveries,
      failed: value.failed
    }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    deliveries: totals.deliveries,
    failed: totals.failed,
    onTime: totals.onTime,
    late: totals.late,
    cashCollected: totals.cashCollected,
    handovers: totals.handovers,
    handoverAmount: totals.handoverAmount,
    pendingHandovers,
    pendingHandoverAmount: totals.pendingHandoverAmount,
    topCourier: couriers.find((courier) => courier.deliveries > 0) ?? null,
    couriers,
    days
  };
}

export async function buildOrderReport(supabase: DbClient, fromValue: string, toValue: string) {
  const fromDate = parseJalaliDate(fromValue);
  const toDate = parseJalaliDate(toValue);
  if (!fromDate || !toDate) throw new Error("تاریخ را به‌شکل سال/ماه/روز جلالی وارد کنید؛ مانند ۱۴۰۴/۰۱/۰۱.");

  const from = startOfTehranDay(fromDate);
  const toExclusive = startOfTehranDay({ ...toDate, day: toDate.day + 1 });
  const days = Math.round((toExclusive - from) / DAY_MS);
  if (days < 1 || days > 366) throw new Error("بازه باید از یک روز تا حداکثر یک سال باشد و تاریخ شروع از پایان جلوتر نباشد.");
  const tomorrowJalali = toJalali(new Date(Date.now() + DAY_MS));
  if (toExclusive > startOfTehranDay({ year: tomorrowJalali.jy, month: tomorrowJalali.jm, day: tomorrowJalali.jd })) {
    throw new Error("تاریخ پایان نمی‌تواند بیش از امروز باشد.");
  }

  const previousFrom = from - days * DAY_MS;
  const [orders, previousOrders, subscriptionSummary, lostDemand, quality, wasteFlour, wholesale] = await Promise.all([
    fetchOrders(supabase, from, toExclusive, true),
    fetchOrders(supabase, previousFrom, from, false),
    fetchSubscriptionSummary(supabase, toExclusive, fromDate, toDate),
    fetchLostDemand(supabase, fromDate, toDate),
    fetchQualitySummary(supabase, fromDate, toDate),
    fetchWasteFlourSummary(supabase, fromDate, toDate),
    fetchWholesaleReport(supabase, gregorianDateString(fromDate), gregorianDateString(toDate))
  ]);
  const [newReturning, prepTime, couriers] = await Promise.all([
    fetchNewReturningSummary(supabase, orders, from, toDate),
    fetchPrepTimeSummary(supabase, orders),
    fetchCourierSummary(supabase, orders, from, toExclusive).catch((): CourierSummary => ({
      deliveries: 0,
      failed: 0,
      onTime: 0,
      late: 0,
      cashCollected: 0,
      handovers: 0,
      handoverAmount: 0,
      pendingHandovers: 0,
      pendingHandoverAmount: 0,
      topCourier: null,
      couriers: [],
      days: []
    }))
  ]);
  const paidOrders = orders.filter((order) => order.payment_status === "paid");
  const previousPaidOrders = previousOrders.filter((order) => order.payment_status === "paid");
  const revenue = paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const previousRevenue = previousPaidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);

  const daily = new Map<string, { orders: number; revenue: number; discount: number; discountedOrders: number }>();
  const fromGregorian = toGregorian(fromDate.year, fromDate.month, fromDate.day);
  const firstDay = Date.UTC(fromGregorian.gy, fromGregorian.gm - 1, fromGregorian.gd);
  for (let index = 0; index < days; index += 1) {
    const day = new Date(firstDay + index * DAY_MS);
    const key = day.toISOString().slice(0, 10);
    daily.set(key, { orders: 0, revenue: 0, discount: 0, discountedOrders: 0 });
  }

  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const paymentMap = new Map<string, { orders: number; revenue: number }>();
  const deliveryMap = new Map<string, { orders: number; revenue: number }>();
  const orderSourceMap = new Map<ReportOrderSource, OrderSourceTotal>([
    ["web", { source: "web", orders: 0, revenue: 0, paidOrders: 0 }],
    ["phone", { source: "phone", orders: 0, revenue: 0, paidOrders: 0 }],
    ["subscription", { source: "subscription", orders: 0, revenue: 0, paidOrders: 0 }]
  ]);
  const productTotals = new Map<string, { name: string; quantity: number; revenue: number }>();
  const customerTotals = new Map<string, { name: string; phone: string; orders: number; revenue: number }>();
  const discountCodeTotals = new Map<string, DiscountCodeReport>();
  let totalDiscount = 0;
  let discountedOrders = 0;
  const cancellationReasons = new Map<string, CancelledReasonSummary>();
  let cancelledOrders = 0;
  let cancelledAmount = 0;

  for (const order of orders) {
    const created = new Date(order.created_at);
    const day = daily.get(dateKey(created));
    if (day) day.orders += 1;
    const localDate = dateKey(created);
    const weekday = new Date(`${localDate}T12:00:00Z`).getUTCDay();
    heatmap[weekday][localHour(created)] += 1;
    const paid = order.payment_status === "paid";
    if (paid && day) day.revenue += Number(order.total || 0);
    if (order.status === "cancelled") {
      cancelledOrders += 1;
      const cancelledTotal = Number(order.total || 0);
      cancelledAmount += cancelledTotal;
      const reasonKey = (order.cancellation_reason ?? "").trim() || "بدون دلیل ثبت‌شده";
      const reason = cancellationReasons.get(reasonKey) ?? { reason: reasonKey, orders: 0, amount: 0 };
      reason.orders += 1;
      reason.amount += cancelledTotal;
      cancellationReasons.set(reasonKey, reason);
    }
    const orderDiscount = Number(order.discount_amount || 0);
    if (orderDiscount > 0) {
      discountedOrders += 1;
      totalDiscount += orderDiscount;
      if (day) {
        day.discount += orderDiscount;
        day.discountedOrders += 1;
      }
      const codeKey = (order.discount_code ?? "").trim() || "بدون کد";
      const code = discountCodeTotals.get(codeKey) ?? { code: codeKey, discount: 0, orders: 0 };
      code.discount += orderDiscount;
      code.orders += 1;
      discountCodeTotals.set(codeKey, code);
    }

    const orderSource = orderSourceMap.get(orderSourceOf(order));
    if (orderSource) {
      orderSource.orders += 1;
      if (paid) {
        orderSource.revenue += Number(order.total || 0);
        orderSource.paidOrders += 1;
      }
    }

    const payment = paymentMap.get(order.payment_method) ?? { orders: 0, revenue: 0 };
    payment.orders += 1;
    if (paid) payment.revenue += Number(order.total || 0);
    paymentMap.set(order.payment_method, payment);

    const delivery = deliveryMap.get(order.delivery_method) ?? { orders: 0, revenue: 0 };
    delivery.orders += 1;
    if (paid) delivery.revenue += Number(order.total || 0);
    deliveryMap.set(order.delivery_method, delivery);

    if (paid) {
      const key = order.customer_phone || order.id;
      const customer = customerTotals.get(key) ?? { name: order.customer_name || "مشتری", phone: order.customer_phone || "", orders: 0, revenue: 0 };
      customer.orders += 1;
      customer.revenue += Number(order.total || 0);
      customerTotals.set(key, customer);
    }
  }

  const items = paidOrders.length ? await fetchItems(supabase, paidOrders.map((order) => order.id)) : [];
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const posOrders = orders.filter((order) => order.source === "pos");
  const posActive = posOrders.filter((order) => !["cancelled", "returned"].includes(String(order.status)));
  const posVoided = posOrders.filter((order) => ["cancelled", "returned"].includes(String(order.status)));
  const posPaymentMap = new Map<string, { orders: number; revenue: number }>();
  const posDailyMap = new Map<string, { orders: number; revenue: number }>();
  const posProductTotals = new Map<string, { name: string; quantity: number; revenue: number }>();
  let posRevenue = 0;
  let posDiscount = 0;
  for (const order of posActive) {
    const amount = Number(order.total) || 0;
    posRevenue += amount;
    posDiscount += Number(order.discount_amount || 0);
    const payment = posPaymentMap.get(order.payment_method) ?? { orders: 0, revenue: 0 };
    payment.orders += 1;
    payment.revenue += amount;
    posPaymentMap.set(order.payment_method, payment);
    const key = dateKey(new Date(order.created_at));
    const day = posDailyMap.get(key) ?? { orders: 0, revenue: 0 };
    day.orders += 1;
    day.revenue += amount;
    posDailyMap.set(key, day);
  }
  const categoryNames = items.length ? await fetchCategoryNames(supabase, items) : new Map<string, string>();
  const categoryTotals = new Map<string, { revenue: number; products: number; orderIds: Set<string> }>();
  for (const item of items) {
    const productKey = item.product_id ?? item.product_name;
    const product = productTotals.get(productKey) ?? { name: item.product_name, quantity: 0, revenue: 0 };
    product.quantity += Number(item.quantity || 0);
    product.revenue += Number(item.line_total || 0);
    productTotals.set(productKey, product);
    if (orderById.get(item.order_id)?.source === "pos") {
      const posProduct = posProductTotals.get(productKey) ?? { name: item.product_name, quantity: 0, revenue: 0 };
      posProduct.quantity += Number(item.quantity || 0);
      posProduct.revenue += Number(item.line_total || 0);
      posProductTotals.set(productKey, posProduct);
    }

    const category = categoryNames.get(productKey) ?? "سایر";
    const totals = categoryTotals.get(category) ?? { revenue: 0, products: 0, orderIds: new Set<string>() };
    totals.revenue += Number(item.line_total || 0);
    totals.products += Number(item.quantity || 0);
    totals.orderIds.add(item.order_id);
    categoryTotals.set(category, totals);
  }

  const dailyRows = [...daily.entries()].map(([date, values]) => ({
    date,
    label: formatJalali(new Date(`${date}T12:00:00Z`)),
    orders: values.orders,
    revenue: values.revenue
  }));

  const discountCodes = [...discountCodeTotals.values()]
    .sort((a, b) => b.discount - a.discount || b.orders - a.orders || a.code.localeCompare(b.code, "fa"));
  const discountSummary: DiscountSummary = {
    totalDiscount,
    discountedOrders,
    share: orders.length ? Math.round((discountedOrders / orders.length) * 100) : null,
    codes: discountCodes,
    topCodes: discountCodes.slice(0, 8),
    days: [...daily.entries()].map(([date, values]) => ({
      date,
      label: formatJalali(new Date(`${date}T12:00:00Z`)),
      discount: values.discount,
      orders: values.discountedOrders
    }))
  };

  const cancelledSummary: CancelledSummary = {
    cancelledOrders,
    totalOrders: orders.length,
    rate: orders.length ? Math.round((cancelledOrders / orders.length) * 100) : null,
    totalAmount: cancelledAmount,
    reasons: [...cancellationReasons.values()].sort(
      (a, b) => b.orders - a.orders || b.amount - a.amount || a.reason.localeCompare(b.reason, "fa")
    )
  };

  return {
    from: formatInputDate({ jy: fromDate.year, jm: fromDate.month, jd: fromDate.day }),
    to: formatInputDate({ jy: toDate.year, jm: toDate.month, jd: toDate.day }),
    days,
    totals: {
      orders: orders.length,
      paidOrders: paidOrders.length,
      revenue,
      averageOrderValue: paidOrders.length ? Math.round(revenue / paidOrders.length) : 0,
      previousOrders: previousOrders.length,
      previousRevenue,
      ordersChange: percentChange(orders.length, previousOrders.length),
      revenueChange: percentChange(revenue, previousRevenue)
    },
    daily: dailyRows,
    topProducts: [...productTotals.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 8),
    topCustomers: [...customerTotals.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
      .map((customer) => ({ ...customer, phone: maskPhone(customer.phone) })),
    categories: [...categoryTotals.entries()]
      .map(([name, value]) => ({ name, revenue: value.revenue, quantity: value.products, orders: value.orderIds.size }))
      .sort((a, b) => b.revenue - a.revenue),
    heatmap,
    paymentMethods: [...paymentMap.entries()].map(([method, value]) => ({ method, ...value })),
    deliveryMethods: [...deliveryMap.entries()].map(([method, value]) => ({ method, ...value })),
    orderSources: [...orderSourceMap.values()],
    subscriptionSummary,
    lostDemand,
    quality,
    wasteFlour,
    wholesale,
    discounts: discountSummary,
    cancelled: cancelledSummary,
    newReturning,
    prepTime,
    posSales: {
      orders: posActive.length,
      revenue: posRevenue,
      voidedOrders: posVoided.length,
      voidedAmount: posVoided.reduce((sum, order) => sum + (Number(order.total) || 0), 0),
      discount: posDiscount,
      averageOrderValue: posActive.length ? Math.round(posRevenue / posActive.length) : 0,
      paymentMethods: [...posPaymentMap.entries()].map(([method, value]) => ({ method, ...value })),
      topProducts: [...posProductTotals.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 8),
      days: [...posDailyMap.entries()]
        .map(([date, value]) => ({
          date,
          label: formatJalali(new Date(`${date}T12:00:00Z`)),
          orders: value.orders,
          revenue: value.revenue
        }))
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    } satisfies PosSalesSummary,
    couriers
  };
}
