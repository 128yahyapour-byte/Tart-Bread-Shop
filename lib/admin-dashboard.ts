import type { DbClient } from "@/lib/db-client";
import { hasAdminPermission, type AdminRole } from "@/lib/auth/permissions";
import {
  dayEndISO,
  dayStartISO,
  dailyStockRemaining,
  dailyStockUsedToday,
  sumByDay,
  tehranDateNDaysAgo,
  tehranToday
} from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { tehranWeekdayId } from "@/lib/schedule";
import { BAKE_BOARD_STATUSES, BAKE_BOARD_STATUS_LABELS } from "@/lib/bake-board";
import { discountStatus } from "@/lib/discount-codes";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { isCashDrawerClosed, loadCashDrawerData, type CashDrawerSummary } from "@/lib/cash-drawer";
import { loadQualityData } from "@/lib/quality";
import { loadWasteData } from "@/lib/waste";
import { loadFlourData } from "@/lib/flour";

/**
 * داده‌های داشبورد مدیریت: خلاصهٔ امروز و ۳۰ روز اخیر، هشدارهای کاری و
 * کارت‌های بخش‌های عملیاتی. هر بخش فقط با مجوز مربوط بارگذاری می‌شود و
 * محاسبه‌ها روی سرور از داده‌های موجود انجام می‌شوند.
 */

export type DashboardAdmin = { role: AdminRole; permissions?: string[] | null };

export type KpiComparison = {
  /** تا این ساعت دیروز (پیش از ظهر) یا کل دیروز (بعد از ظهر) */
  mode: "same-time" | "full-day";
  previous: number;
  /** درصد تغییر؛ وقتی دیروز داده‌ای نبود null است */
  percent: number | null;
};

export type DashboardKpis = {
  salesToday: number;
  salesYesterday: number;
  ordersToday: number;
  ordersYesterday: number;
  avgToday: number;
  avgYesterday: number;
  cancelledToday: number;
  deliveredToday: number;
  pending: number;
  newOrders: number;
  newCustomers: number;
  cardReceiptsPending: number;
  comparisons: {
    sales: KpiComparison;
    orders: KpiComparison;
    newCustomers: KpiComparison;
    pending: KpiComparison;
  };
};

export type DashboardRecentOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  total: number;
  status: string;
  payment_status: string;
  created_at: string;
};

export type DashboardLowStock = {
  id: string;
  name: string;
  dailyStock: number;
  used: number;
  remaining: number;
};

export type DashboardStatusCount = { status: string; label: string; count: number };

export type DashboardPaymentSplit = { paid: number; pending: number; other: number };

export type DashboardBakeBoard = {
  total: number;
  statuses: { status: string; label: string; count: number }[];
  slots: { label: string; count: number }[];
};

export type DashboardQuality = {
  count: number;
  averageScore: number | null;
  activeCount: number;
  missing: { id: string; name: string }[];
  low: { productId: string; name: string; average: number }[];
};

export type DashboardCash = {
  summary: CashDrawerSummary;
  closed: boolean;
  difference: number | null;
  yesterdayClosed: boolean;
};

export type DashboardWaste = { totalPieces: number; totalValue: number; entries: number };
export type DashboardFlour = { totalSacks: number; totalWeight: number; deliveries: number };
export type DashboardSubscriptions = { active: number; paused: number; draftsToday: number };
export type DashboardInventory = { waitTotal: number; waitPending: number };
export type DashboardDiscounts = { activeCodes: number; usedToday: number; discountToday: number };
export type DashboardCapacity = { configured: number; totalCapacity: number; reserved: number; remaining: number };
export type DashboardBlackouts = { count: number; wholeDay: number };
export type DashboardCustomers = { total: number; vip: number; blocked: number };
export type DashboardContent = { reviewsPending: number; testimonialsPending: number };

export type DashboardChartDay = {
  label: string;
  value: number;
  /** جمعه تهران */
  friday: boolean;
  /** روز بدون تحویل (بستن کل روز) */
  closed: boolean;
};

export type AdminDashboardData = {
  today: string;
  kpis: DashboardKpis;
  chart: DashboardChartDay[];
  /** خط هدف: میانگین هفتهٔ گذشته (یا ماه گذشته)؛ در نبود دادهٔ کافی null و پنهان */
  chartTarget: { value: number; label: string } | null;
  recentOrders: DashboardRecentOrder[];
  lowStock: DashboardLowStock[];
  todayStatuses: DashboardStatusCount[];
  paymentToday: DashboardPaymentSplit;
  bakeBoard: DashboardBakeBoard | null;
  quality: DashboardQuality | null;
  cash: DashboardCash | null;
  waste: DashboardWaste | null;
  flour: DashboardFlour | null;
  subscriptions: DashboardSubscriptions | null;
  inventory: DashboardInventory | null;
  discounts: DashboardDiscounts | null;
  capacity: DashboardCapacity | null;
  blackouts: DashboardBlackouts | null;
  customers: DashboardCustomers | null;
  content: DashboardContent | null;
  errors: string[];
};

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

const statusOrder = ["new", "confirmed", "baking", "ready", "out_for_delivery", "delivered", "cancelled", "returned"];

function slotShort(slot: string): string {
  const index = slot.indexOf(" (");
  return index < 0 ? slot : slot.slice(0, index);
}

async function attempt<T>(loader: () => Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try {
    return { data: await loader(), error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error && error.message ? error.message : "بارگذاری این بخش انجام نشد؛ دوباره تلاش کنید." };
  }
}

async function loadBakeBoardSection(supabase: DbClient, today: string): Promise<DashboardBakeBoard> {
  const { data, error } = await supabase
    .from("orders")
    .select("status, delivery_time_slot")
    .eq("delivery_date", today)
    .in("status", [...BAKE_BOARD_STATUSES]);
  if (error) throw new Error("خواندن سفارش‌های تختهٔ پخت امروز انجام نشد؛ دوباره تلاش کنید.");

  const rows = (data ?? []) as { status: string; delivery_time_slot: string | null }[];
  const statuses = BAKE_BOARD_STATUSES.map((status) => ({
    status,
    label: BAKE_BOARD_STATUS_LABELS[status] ?? status,
    count: rows.filter((row) => row.status === status).length
  }));
  const slots = DELIVERY_SLOTS.map((slot) => ({
    label: slotShort(slot),
    count: rows.filter((row) => row.delivery_time_slot === slot).length
  }));
  const otherCount = rows.filter((row) => !row.delivery_time_slot || !(DELIVERY_SLOTS as readonly string[]).includes(row.delivery_time_slot)).length;
  if (otherCount > 0) slots.push({ label: "بدون بازه", count: otherCount });
  return { total: rows.length, statuses, slots };
}

async function loadQualitySection(
  supabase: DbClient,
  today: string,
  activeProducts: { id: string; name: string }[]
): Promise<DashboardQuality> {
  const data = await loadQualityData(supabase, today);
  const checked = new Set(data.checks.map((check) => check.product_id));
  const missing = activeProducts.filter((product) => !checked.has(product.id)).map((product) => ({ id: product.id, name: product.name }));
  const low = data.checks
    .filter(
      (check) =>
        check.average <= 2 ||
        [check.bake_score, check.salt_score, check.texture_score, check.weight_score].some((score) => score === 1)
    )
    .map((check) => ({ productId: check.product_id, name: check.product_name, average: check.average }));
  return { count: data.count, averageScore: data.averageScore, activeCount: activeProducts.length, missing, low };
}

async function loadCashSection(supabase: DbClient, today: string, yesterday: string): Promise<DashboardCash> {
  const data = await loadCashDrawerData(supabase, today);
  const { data: yesterdayClose, error } = await supabase
    .from("daily_cash_closes")
    .select("id, closed_at, reopened_at")
    .eq("close_date", yesterday)
    .maybeSingle();
  if (error) throw new Error("خواندن حساب صندوق روز گذشته انجام نشد؛ دوباره تلاش کنید.");
  return {
    summary: data.summary,
    closed: isCashDrawerClosed(data.close),
    difference: data.close ? Number(data.close.difference) || 0 : null,
    yesterdayClosed: Boolean(yesterdayClose && !yesterdayClose.reopened_at)
  };
}

async function loadSubscriptionsSection(supabase: DbClient, today: string): Promise<DashboardSubscriptions> {
  const [active, paused, drafts] = await Promise.all([
    supabase.from("bread_subscriptions").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("bread_subscriptions").select("id", { count: "exact", head: true }).eq("status", "paused"),
    supabase
      .from("bread_subscription_drafts")
      .select("id", { count: "exact", head: true })
      .eq("delivery_date", today)
      .eq("status", "pending")
  ]);
  if (active.error || paused.error || drafts.error) {
    throw new Error("خواندن آمار اشتراک نان انجام نشد؛ دوباره تلاش کنید.");
  }
  return { active: active.count ?? 0, paused: paused.count ?? 0, draftsToday: drafts.count ?? 0 };
}

async function loadInventorySection(supabase: DbClient, today: string): Promise<DashboardInventory> {
  const [total, pending] = await Promise.all([
    supabase.from("product_wait_requests").select("id", { count: "exact", head: true }).eq("wait_date", today),
    supabase
      .from("product_wait_requests")
      .select("id", { count: "exact", head: true })
      .eq("wait_date", today)
      .is("notified_at", null)
  ]);
  if (total.error || pending.error) {
    throw new Error("خواندن درخواست‌های «خبرم کن» امروز انجام نشد؛ دوباره تلاش کنید.");
  }
  return { waitTotal: total.count ?? 0, waitPending: pending.count ?? 0 };
}

async function loadDiscountsSection(supabase: DbClient, today: string): Promise<DashboardDiscounts> {
  const { data: codes, error } = await supabase
    .from("discount_codes")
    .select("is_active, starts_at, expires_at, max_uses, used_count");
  if (error) throw new Error("خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");

  const now = Date.now();
  const activeCodes = ((codes ?? []) as any[]).filter(
    (row) =>
      discountStatus(
        {
          is_active: Boolean(row.is_active),
          starts_at: row.starts_at ?? null,
          expires_at: row.expires_at ?? null,
          max_uses: row.max_uses === null || row.max_uses === undefined ? null : Number(row.max_uses),
          used_count: Number(row.used_count) || 0
        },
        now
      ) === "active"
  ).length;

  const { data: usage, error: usageError } = await supabase
    .from("discount_usage")
    .select("discount_amount")
    .gte("used_at", dayStartISO(today))
    .lte("used_at", dayEndISO(today));
  if (usageError) throw new Error("خواندن استفاده از کدهای تخفیف امروز انجام نشد؛ دوباره تلاش کنید.");

  const usageRows = (usage ?? []) as { discount_amount: number | string }[];
  return {
    activeCodes,
    usedToday: usageRows.length,
    discountToday: usageRows.reduce((sum, row) => sum + (Number(row.discount_amount) || 0), 0)
  };
}

async function loadCapacitySection(supabase: DbClient, today: string): Promise<DashboardCapacity> {
  const [capacityRes, ordersRes] = await Promise.all([
    supabase
      .from("delivery_slot_capacities")
      .select("delivery_method, delivery_time_slot, capacity")
      .eq("delivery_date", today),
    supabase
      .from("orders")
      .select("delivery_method, delivery_time_slot")
      .eq("delivery_date", today)
      .not("status", "in", "(cancelled,returned)")
  ]);
  if (capacityRes.error || ordersRes.error) {
    throw new Error("خواندن ظرفیت تحویل امروز انجام نشد؛ دوباره تلاش کنید.");
  }

  const reservedByKey = new Map<string, number>();
  for (const order of (ordersRes.data ?? []) as { delivery_method: string; delivery_time_slot: string | null }[]) {
    const key = `${order.delivery_method}|${order.delivery_time_slot ?? ""}`;
    reservedByKey.set(key, (reservedByKey.get(key) ?? 0) + 1);
  }

  let configured = 0;
  let totalCapacity = 0;
  let reserved = 0;
  let remaining = 0;
  for (const row of (capacityRes.data ?? []) as { delivery_method: string; delivery_time_slot: string; capacity: number }[]) {
    const capacity = Number(row.capacity) || 0;
    if (capacity <= 0) continue;
    configured += 1;
    totalCapacity += capacity;
    const used = reservedByKey.get(`${row.delivery_method}|${row.delivery_time_slot}`) ?? 0;
    reserved += used;
    remaining += Math.max(0, capacity - used);
  }
  return { configured, totalCapacity, reserved, remaining };
}

async function loadBlackoutsSection(supabase: DbClient, today: string): Promise<DashboardBlackouts> {
  const { data, error } = await supabase
    .from("delivery_blackouts")
    .select("delivery_method, closed_slots")
    .eq("delivery_date", today);
  if (error) throw new Error("خواندن روزهای بدون تحویل امروز انجام نشد؛ دوباره تلاش کنید.");
  const rows = (data ?? []) as { closed_slots: string[] | null }[];
  return {
    count: rows.length,
    wholeDay: rows.filter((row) => !row.closed_slots || row.closed_slots.length === 0).length
  };
}

async function loadCustomersSection(supabase: DbClient): Promise<DashboardCustomers> {
  const [total, vip, blocked] = await Promise.all([
    supabase.from("customers").select("id", { count: "exact", head: true }),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("is_vip", true),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("is_blocked", true)
  ]);
  if (total.error || vip.error || blocked.error) {
    throw new Error("خواندن آمار مشتریان انجام نشد؛ دوباره تلاش کنید.");
  }
  return { total: total.count ?? 0, vip: vip.count ?? 0, blocked: blocked.count ?? 0 };
}

async function loadContentSection(supabase: DbClient, canReviews: boolean, canTestimonials: boolean): Promise<DashboardContent> {
  const [reviews, testimonials] = await Promise.all([
    canReviews
      ? supabase.from("product_reviews").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ data: [], error: null, count: 0 }),
    canTestimonials
      ? supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ data: [], error: null, count: 0 })
  ]);
  if (reviews.error || testimonials.error) {
    throw new Error("خواندن نظرها و بازخوردهای در انتظار انجام نشد؛ دوباره تلاش کنید.");
  }
  return { reviewsPending: reviews.count ?? 0, testimonialsPending: testimonials.count ?? 0 };
}

/** وضعیت‌های «در انتظار» تا رسیدن به دست مشتری */
const PENDING_STATUSES = ["new", "confirmed", "baking", "ready"];

/**
 * شمار سفارش‌های در انتظار در یک لحظهٔ گذشته: از تاریخچهٔ وضعیت، آخرین
 * وضعیت هر سفارش تا آن لحظه خوانده می‌شود. تاریخچهٔ ۴۵ روز پیش از آن لحظه
 * بررسی می‌شود تا کوئری محدود بماند.
 */
async function countPendingAtCutoff(supabase: DbClient, cutoffISO: string): Promise<number> {
  const horizon = new Date(new Date(cutoffISO).getTime() - 45 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("order_status_history")
    .select("order_id, to_status, created_at")
    .gte("created_at", horizon)
    .lte("created_at", cutoffISO)
    .order("created_at", { ascending: false });
  if (error) throw new Error("خواندن وضعیت سفارش‌های دیروز انجام نشد؛ دوباره تلاش کنید.");
  const seen = new Set<string>();
  let count = 0;
  for (const row of (data ?? []) as { order_id: string | null; to_status: string }[]) {
    if (!row.order_id || seen.has(row.order_id)) continue;
    seen.add(row.order_id);
    if (PENDING_STATUSES.includes(row.to_status)) count += 1;
  }
  return count;
}

function buildKpiComparison(
  current: number,
  previous: number,
  mode: "same-time" | "full-day"
): KpiComparison {
  return {
    mode,
    previous,
    percent: previous > 0 ? Math.round(((current - previous) / previous) * 100) : null
  };
}

export async function loadAdminDashboard(
  supabase: DbClient,
  admin: DashboardAdmin,
  today = tehranToday()
): Promise<AdminDashboardData> {
  const can = (permission: string) => hasAdminPermission(admin, permission);
  const errors: string[] = [];
  const addError = (error: string | null | undefined) => {
    if (error && !errors.includes(error)) errors.push(error);
  };

  const yesterday = tehranDateNDaysAgo(1);
  const todayStart = dayStartISO(today);
  const yesterdayStart = dayStartISO(yesterday);
  const yesterdayEnd = dayEndISO(yesterday);
  const monthStart = dayStartISO(tehranDateNDaysAgo(29));

  /* بازهٔ مقایسه با دیروز: تا این ساعت دیروز پیش از ظهر، و از ظهر به بعد کل دیروز */
  const nowMs = Date.now();
  const tehranHour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", hour12: false }).format(new Date(nowMs))
  ) % 24;
  const comparisonMode: "same-time" | "full-day" = tehranHour >= 12 ? "full-day" : "same-time";
  const yesterdayCutoffISO =
    comparisonMode === "full-day" ? yesterdayEnd : new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
  const yesterdayCutoffMs = new Date(yesterdayCutoffISO).getTime();

  const canOrders = can("orders.view");
  const canInventory = can("inventory.view");
  const canQuality = can("quality.view");
  const canCash = can("cash_drawer.view");
  const canWaste = can("waste.view");
  const canFlour = can("flour.view");
  const canSubscriptions = can("subscriptions.view");
  const canDiscounts = can("discounts.view");
  const canCapacity = can("delivery_capacity.view");
  const canBlackouts = can("delivery_blackouts.view");
  const canCustomers = can("customers.view");
  const canReviews = can("reviews.view");
  const canTestimonials = can("testimonials.view");
  const needProducts = canInventory || canQuality;

  const [
    todayRes,
    yesterdayRes,
    pendingRes,
    newOrdersRes,
    newCustomersRes,
    monthRes,
    recentRes,
    productsRes,
    cardPendingRes,
    yesterdayCustomersRes,
    pendingYesterdayAttempt
  ] = await Promise.all([
      supabase
        .from("orders")
        .select("total, status, payment_status, created_at")
        .gte("created_at", todayStart),
      supabase.from("orders").select("total, status, created_at").gte("created_at", yesterdayStart).lte("created_at", yesterdayEnd),
      supabase.from("orders").select("id", { count: "exact", head: true }).in("status", PENDING_STATUSES),
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "new"),
      supabase.from("customers").select("id", { count: "exact", head: true }).gte("registered_at", todayStart),
      supabase.from("orders").select("total, created_at").gte("created_at", monthStart).not("status", "in", "(cancelled,returned)"),
      supabase
        .from("orders")
        .select("id, order_number, customer_name, customer_phone, total, status, payment_status, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
      needProducts
        ? supabase
            .from("products")
            .select("id, name, daily_stock, daily_stock_used, daily_stock_date")
            .eq("is_active", true)
            .order("name")
        : Promise.resolve({ data: [], error: null }),
      canOrders
        ? supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .in("payment_method", ["card_to_card", "bank_transfer"])
            .eq("receipt_status", "pending")
        : Promise.resolve({ data: [], error: null, count: 0 }),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .gte("registered_at", yesterdayStart)
        .lte("registered_at", yesterdayCutoffISO),
      attempt(() => countPendingAtCutoff(supabase, yesterdayCutoffISO))
    ]);

  if (todayRes.error) addError("خواندن سفارش‌های امروز انجام نشد؛ دوباره تلاش کنید.");
  if (yesterdayRes.error) addError("خواندن سفارش‌های دیروز انجام نشد؛ دوباره تلاش کنید.");
  if (pendingRes.error || newOrdersRes.error) addError("خواندن شمار سفارش‌های در انتظار انجام نشد؛ دوباره تلاش کنید.");
  if (newCustomersRes.error) addError("خواندن مشتریان جدید امروز انجام نشد؛ دوباره تلاش کنید.");
  if (monthRes.error) addError("خواندن فروش ۳۰ روز اخیر انجام نشد؛ دوباره تلاش کنید.");
  if (recentRes.error) addError("خواندن سفارش‌های اخیر انجام نشد؛ دوباره تلاش کنید.");
  if (productsRes.error) addError("خواندن محصولات فعال انجام نشد؛ دوباره تلاش کنید.");
  if (cardPendingRes.error) addError("خواندن رسیدهای کارت‌به‌کارت انجام نشد؛ دوباره تلاش کنید.");
  if (yesterdayCustomersRes.error) addError("خواندن مشتریان جدید دیروز انجام نشد؛ دوباره تلاش کنید.");
  if (pendingYesterdayAttempt.error) addError(pendingYesterdayAttempt.error);

  const todayRows = (todayRes.data ?? []) as {
    total: number;
    status: string;
    payment_status: string;
    created_at: string;
  }[];
  const activeToday = todayRows.filter((row) => !["cancelled", "returned"].includes(row.status));
  const salesToday = activeToday.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
  const ordersToday = activeToday.length;
  const cancelledToday = todayRows.length - activeToday.length;
  const deliveredToday = activeToday.filter((row) => row.status === "delivered").length;
  const avgToday = ordersToday ? Math.round(salesToday / ordersToday) : 0;

  const yesterdayRows = (yesterdayRes.data ?? []) as { total: number; status: string; created_at: string }[];
  const activeYesterday = yesterdayRows.filter((row) => !["cancelled", "returned"].includes(row.status));
  const salesYesterday = activeYesterday.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
  const ordersYesterday = activeYesterday.length;
  const avgYesterday = ordersYesterday ? Math.round(salesYesterday / ordersYesterday) : 0;

  /* همان بازهٔ زمانی دیروز برای خط مقایسهٔ کارت‌های KPI */
  const yesterdayWindowRows =
    comparisonMode === "full-day"
      ? activeYesterday
      : activeYesterday.filter((row) => new Date(row.created_at).getTime() <= yesterdayCutoffMs);
  const salesYesterdayWindow = yesterdayWindowRows.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
  const ordersYesterdayWindow = yesterdayWindowRows.length;
  const newCustomersToday = newCustomersRes.count ?? 0;
  const newCustomersYesterdayWindow = yesterdayCustomersRes.count ?? 0;
  const pendingToday = pendingRes.count ?? 0;
  const pendingYesterdayWindow = pendingYesterdayAttempt.data ?? 0;
  const comparisons = {
    sales: buildKpiComparison(salesToday, salesYesterdayWindow, comparisonMode),
    orders: buildKpiComparison(ordersToday, ordersYesterdayWindow, comparisonMode),
    newCustomers: buildKpiComparison(newCustomersToday, newCustomersYesterdayWindow, comparisonMode),
    pending: buildKpiComparison(pendingToday, pendingYesterdayWindow, comparisonMode)
  };

  const paymentToday: DashboardPaymentSplit = {
    paid: activeToday.filter((row) => row.payment_status === "paid").length,
    pending: activeToday.filter((row) => row.payment_status === "pending").length,
    other: activeToday.filter((row) => row.payment_status !== "paid" && row.payment_status !== "pending").length
  };

  const todayStatuses: DashboardStatusCount[] = statusOrder
    .map((status) => ({
      status,
      label: statusLabels[status] ?? status,
      count: todayRows.filter((row) => row.status === status).length
    }))
    .filter((entry) => entry.count > 0);

  const days = Array.from({ length: 30 }, (_, i) => tehranDateNDaysAgo(29 - i));
  const sums = sumByDay(
    ((monthRes.data ?? []) as { total: number; created_at: string }[]).map((row) => ({
      created_at: row.created_at,
      total: Number(row.total) || 0
    })),
    days
  );

  /* روزهای بدون تحویل (بستن کل روز) در بازهٔ نمودار — خطا هم پنهان می‌ماند و نشان نمی‌شود */
  const closedDays = new Set<string>();
  try {
    const { data: blackoutRows, error: blackoutError } = await supabase
      .from("delivery_blackouts")
      .select("delivery_date, closed_slots")
      .gte("delivery_date", days[0])
      .lte("delivery_date", days[days.length - 1]);
    if (!blackoutError) {
      for (const row of (blackoutRows ?? []) as { delivery_date: string; closed_slots: string[] | null }[]) {
        if (!row.closed_slots || row.closed_slots.length === 0) closedDays.add(String(row.delivery_date));
      }
    }
  } catch {
    /* نشان‌های تعطیلی اختیاری‌اند */
  }

  const chart: DashboardChartDay[] = days.map((day) => {
    const [jy, jm, jd] = day.split("-").map(Number);
    const weekday = tehranWeekdayId(new Date(`${day}T12:00:00+03:30`));
    return {
      label: formatJalali(`${jy}-${String(jm).padStart(2, "0")}-${String(jd).padStart(2, "0")}`).slice(5),
      value: sums.get(day) ?? 0,
      friday: weekday === "jome",
      closed: closedDays.has(day)
    };
  });

  /* خط هدف: میانگین روزانهٔ فروش هفتهٔ گذشته (۷ روز پیش از امروز)؛ اگر دادهٔ
     هفتهٔ کافی نبود، میانگین ماه گذشته (بدون امروز) و در نبود آن پنهان می‌شود. */
  const chartTarget = ((): { value: number; label: string } | null => {
    const averageOf = (targetDays: string[]): { value: number; daysWithData: number } => {
      let total = 0;
      let daysWithData = 0;
      for (const day of targetDays) {
        const value = sums.get(day) ?? 0;
        total += value;
        if (value > 0) daysWithData += 1;
      }
      return { value: targetDays.length ? Math.round(total / targetDays.length) : 0, daysWithData };
    };
    const week = averageOf(days.slice(22, 29));
    if (week.daysWithData >= 5) return { value: week.value, label: "میانگین هفتهٔ گذشته" };
    const month = averageOf(days.slice(0, 29));
    if (month.daysWithData >= 15) return { value: month.value, label: "میانگین ماه گذشته" };
    return null;
  })();

  const recentOrders: DashboardRecentOrder[] = ((recentRes.data ?? []) as any[]).map((row) => ({
    id: row.id,
    order_number: row.order_number,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    total: Number(row.total) || 0,
    status: row.status,
    payment_status: row.payment_status,
    created_at: row.created_at
  }));

  const activeProducts = needProducts
    ? ((productsRes.data ?? []) as {
        id: string;
        name: string;
        daily_stock: number | null;
        daily_stock_used: number | null;
        daily_stock_date: string | null;
      }[]).map((product) => {
        const used = dailyStockUsedToday(product, today);
        return {
          id: product.id,
          name: product.name,
          dailyStock: Number(product.daily_stock) || 0,
          used,
          remaining: dailyStockRemaining(product.daily_stock, used)
        };
      })
    : [];

  const lowStock: DashboardLowStock[] = canInventory
    ? activeProducts
        .filter((product) => product.dailyStock > 0 && product.remaining >= 0 && product.remaining <= 5)
        .map((product) => ({
          id: product.id,
          name: product.name,
          dailyStock: product.dailyStock,
          used: product.used,
          remaining: product.remaining
        }))
    : [];

  const [bakeRes, qualityRes, cashRes, wasteRes, flourRes, subsRes, invRes, discRes, capRes, blackoutRes, custRes, contentRes] =
    await Promise.all([
      can("bake_board.view") ? attempt(() => loadBakeBoardSection(supabase, today)) : Promise.resolve(null),
      canQuality
        ? attempt(() => loadQualitySection(supabase, today, activeProducts.map((product) => ({ id: product.id, name: product.name }))))
        : Promise.resolve(null),
      canCash ? attempt(() => loadCashSection(supabase, today, yesterday)) : Promise.resolve(null),
      canWaste ? attempt(async () => {
        const data = await loadWasteData(supabase, today);
        return { totalPieces: data.totalPieces, totalValue: data.totalValue, entries: data.entries.length };
      }) : Promise.resolve(null),
      canFlour ? attempt(async () => {
        const data = await loadFlourData(supabase, today);
        return { totalSacks: data.totalSacks, totalWeight: data.totalWeight, deliveries: data.deliveries.length };
      }) : Promise.resolve(null),
      canSubscriptions ? attempt(() => loadSubscriptionsSection(supabase, today)) : Promise.resolve(null),
      canInventory ? attempt(() => loadInventorySection(supabase, today)) : Promise.resolve(null),
      canDiscounts ? attempt(() => loadDiscountsSection(supabase, today)) : Promise.resolve(null),
      canCapacity ? attempt(() => loadCapacitySection(supabase, today)) : Promise.resolve(null),
      canBlackouts ? attempt(() => loadBlackoutsSection(supabase, today)) : Promise.resolve(null),
      canCustomers ? attempt(() => loadCustomersSection(supabase)) : Promise.resolve(null),
      canReviews || canTestimonials
        ? attempt(() => loadContentSection(supabase, canReviews, canTestimonials))
        : Promise.resolve(null)
    ]);

  const section = <T,>(result: { data: T | null; error: string | null } | null): T | null => {
    if (!result) return null;
    addError(result.error);
    return result.data;
  };

  return {
    today,
    kpis: {
      salesToday,
      salesYesterday,
      ordersToday,
      ordersYesterday,
      avgToday,
      avgYesterday,
      cancelledToday,
      deliveredToday,
      pending: pendingToday,
      newOrders: newOrdersRes.count ?? 0,
      newCustomers: newCustomersToday,
      cardReceiptsPending: cardPendingRes.count ?? 0,
      comparisons
    },
    chart,
    chartTarget,
    recentOrders,
    lowStock,
    todayStatuses,
    paymentToday,
    bakeBoard: section(bakeRes),
    quality: section(qualityRes),
    cash: section(cashRes),
    waste: section(wasteRes),
    flour: section(flourRes),
    subscriptions: section(subsRes),
    inventory: section(invRes),
    discounts: section(discRes),
    capacity: section(capRes),
    blackouts: section(blackoutRes),
    customers: section(custRes),
    content: section(contentRes),
    errors
  };
}
