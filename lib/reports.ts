import type { DbClient } from "@/lib/db-client";
import { formatJalali, isJalaliLeap, toGregorian, toJalali } from "@/lib/jalali";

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
  customer_name: string;
  customer_phone: string;
  source?: string | null;
  subscription_id?: string | null;
  discount_amount?: number | null;
  discount_code?: string | null;
  status?: string | null;
  cancellation_reason?: string | null;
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
    ? supabase.from("orders").select("id, created_at, total, payment_status, payment_method, delivery_method, customer_name, customer_phone, source, subscription_id, discount_amount, discount_code, status, cancellation_reason", { count: "exact" })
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

/** آمار اشتراک هفتگی در بازه: اشتراک‌های ثبت‌شده به تفکیک وضعیت و پیش‌نویس‌های همان روزها. */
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
    throw new Error("گزارش اشتراک هفتگی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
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
    if (error) throw new Error("گزارش اشتراک هفتگی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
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
    if (error) throw new Error("گزارش اشتراک هفتگی بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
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
  const [orders, previousOrders, subscriptionSummary, lostDemand, quality] = await Promise.all([
    fetchOrders(supabase, from, toExclusive, true),
    fetchOrders(supabase, previousFrom, from, false),
    fetchSubscriptionSummary(supabase, toExclusive, fromDate, toDate),
    fetchLostDemand(supabase, fromDate, toDate),
    fetchQualitySummary(supabase, fromDate, toDate)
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
  const categoryNames = items.length ? await fetchCategoryNames(supabase, items) : new Map<string, string>();
  const categoryTotals = new Map<string, { revenue: number; products: number; orderIds: Set<string> }>();
  for (const item of items) {
    const productKey = item.product_id ?? item.product_name;
    const product = productTotals.get(productKey) ?? { name: item.product_name, quantity: 0, revenue: 0 };
    product.quantity += Number(item.quantity || 0);
    product.revenue += Number(item.line_total || 0);
    productTotals.set(productKey, product);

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
    discounts: discountSummary,
    cancelled: cancelledSummary
  };
}
