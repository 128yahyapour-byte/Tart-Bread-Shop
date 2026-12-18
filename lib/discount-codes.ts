import type { DbClient } from "@/lib/db-client";
import { dayEndISO, dayStartISO, tehranToday } from "@/lib/admin/tehran";
import { jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";

/**
 * بخش مدیریت کدهای تخفیف: فهرست، وضعیت و آمار خلاصهٔ کدها.
 * قواعد اعتبارسنجی و قیمت‌گذاری همان قواعد مسیر ثبت سفارش است.
 */

export const DISCOUNT_TYPES = ["percent", "fixed"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  percent: "درصدی",
  fixed: "مبلغ ثابت"
};

export const DISCOUNT_STATUSES = ["active", "scheduled", "expired", "exhausted", "inactive"] as const;
export type DiscountStatus = (typeof DISCOUNT_STATUSES)[number];

export const DISCOUNT_STATUS_LABELS: Record<DiscountStatus, string> = {
  active: "فعال",
  scheduled: "زمان‌بندی‌شده",
  expired: "منقضی",
  exhausted: "تمام‌شده",
  inactive: "غیرفعال"
};

export const DISCOUNT_APPLIES_TO = ["all", "product", "category"] as const;
export type DiscountAppliesTo = (typeof DISCOUNT_APPLIES_TO)[number];

export const DISCOUNT_APPLIES_TO_LABELS: Record<DiscountAppliesTo, string> = {
  all: "همهٔ محصولات",
  product: "محصول‌های انتخابی",
  category: "دسته‌های انتخابی"
};

export const DISCOUNT_CODE_PATTERN = /^[A-Z0-9_-]+$/;

export type DiscountProduct = { id: string; name: string; is_active: boolean };
export type DiscountCategory = { id: string; name: string };

export type DiscountCode = {
  id: string;
  code: string;
  title: string | null;
  description: string | null;
  type: DiscountType;
  value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  max_uses: number | null;
  max_uses_per_customer: number;
  used_count: number;
  applies_to: DiscountAppliesTo;
  applies_to_ids: string[];
  applies_to_names: string[];
  first_order_only: boolean;
  new_customers_only: boolean;
  vip_only: boolean;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  auto_apply: boolean;
  stackable: boolean;
  combine_with_points: boolean;
  combine_with_referral: boolean;
  campaign_name: string | null;
  created_at: string;
  status: DiscountStatus;
  status_label: string;
  type_label: string;
  applies_to_label: string;
};

export type DiscountSummary = {
  today: string;
  monthLabel: string;
  activeCount: number;
  usedToday: number;
  discountThisMonth: number;
};

export type DiscountData = {
  codes: DiscountCode[];
  summary: DiscountSummary;
  products: DiscountProduct[];
  categories: DiscountCategory[];
};

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isDiscountDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

/** ساعت به شکل HH:MM در شبانه‌روز */
export function isDiscountTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** وضعیت نمایشی کد از روی فعال‌بودن، زمان شروع، انقضا و سقف مصرف */
export function discountStatus(
  code: {
    is_active: boolean;
    starts_at?: string | null;
    expires_at?: string | null;
    max_uses?: number | null;
    used_count?: number | null;
  },
  now = Date.now()
): DiscountStatus {
  if (!code.is_active) return "inactive";
  const expires = code.expires_at ? new Date(code.expires_at).getTime() : null;
  if (expires !== null && !Number.isNaN(expires) && expires < now) return "expired";
  const maxUses = code.max_uses === null || code.max_uses === undefined ? null : Number(code.max_uses);
  const used = Number(code.used_count) || 0;
  if (maxUses !== null && used >= maxUses) return "exhausted";
  const starts = code.starts_at ? new Date(code.starts_at).getTime() : null;
  if (starts !== null && !Number.isNaN(starts) && starts > now) return "scheduled";
  return "active";
}

const pad = (value: number): string => String(value).padStart(2, "0");

/** بازهٔ ماه جلالی جاری به تاریخ میلادی تهران: [ابتدا، ابتدای ماه بعد) */
function jalaliMonthRange(today: string): { start: string; end: string; jy: number; jm: number } | null {
  const parsed = new Date(`${today}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  const { jy, jm } = toJalali(parsed);
  if (jm < 1 || jm > 12) return null;
  const startG = toGregorian(jy, jm, 1);
  const next = jm === 12 ? { jy: jy + 1, jm: 1 } : { jy, jm: jm + 1 };
  const endG = toGregorian(next.jy, next.jm, 1);
  return {
    start: `${startG.gy}-${pad(startG.gm)}-${pad(startG.gd)}`,
    end: `${endG.gy}-${pad(endG.gm)}-${pad(endG.gd)}`,
    jy,
    jm
  };
}

/** فهرست کدهای تخفیف، آمار خلاصه و محصولات/دسته‌های قابل انتخاب */
export async function loadDiscountData(supabase: DbClient, today = tehranToday()): Promise<DiscountData> {
  const { data: codeRows, error: codesError } = await supabase
    .from("discount_codes")
    .select("*")
    .order("created_at", { ascending: false });
  if (codesError) {
    throw new Error("فهرست کدهای تخفیف بارگذاری نشد؛ اجرای مهاجرت کدهای تخفیف را بررسی کنید.");
  }

  const { data: productRows, error: productsError } = await supabase
    .from("products")
    .select("id, name, is_active")
    .order("name");
  if (productsError) {
    throw new Error("فهرست محصولات بارگذاری نشد؛ دوباره تلاش کنید.");
  }
  const { data: categoryRows, error: categoriesError } = await supabase
    .from("categories")
    .select("id, name")
    .order("sort_order");
  if (categoriesError) {
    throw new Error("فهرست دسته‌بندی‌ها بارگذاری نشد؛ دوباره تلاش کنید.");
  }

  const products: DiscountProduct[] = ((productRows ?? []) as any[]).map((row) => ({
    id: row.id,
    name: row.name,
    is_active: Boolean(row.is_active)
  }));
  const categories: DiscountCategory[] = ((categoryRows ?? []) as any[]).map((row) => ({
    id: row.id,
    name: row.name
  }));
  const productNames = new Map(products.map((product) => [product.id, product.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  const now = Date.now();
  const codes: DiscountCode[] = ((codeRows ?? []) as any[]).map((row) => {
    const appliesTo = (row.applies_to === "product" || row.applies_to === "category" ? row.applies_to : "all") as DiscountAppliesTo;
    const ids: string[] = Array.isArray(row.applies_to_ids)
      ? row.applies_to_ids.filter((id: unknown): id is string => typeof id === "string")
      : [];
    const names = appliesTo === "product"
      ? ids.map((id) => productNames.get(id)).filter((name): name is string => Boolean(name))
      : appliesTo === "category"
        ? ids.map((id) => categoryNames.get(id)).filter((name): name is string => Boolean(name))
        : [];
    const usedCount = Number(row.used_count) || 0;
    const maxUses = row.max_uses === null || row.max_uses === undefined ? null : Number(row.max_uses);
    const status = discountStatus(
      {
        is_active: Boolean(row.is_active),
        starts_at: row.starts_at ?? null,
        expires_at: row.expires_at ?? null,
        max_uses: maxUses,
        used_count: usedCount
      },
      now
    );
    const type: DiscountType = row.type === "fixed" ? "fixed" : "percent";
    return {
      id: row.id,
      code: String(row.code ?? ""),
      title: row.title ?? null,
      description: row.description ?? null,
      type,
      value: Number(row.value) || 0,
      max_discount_amount: row.max_discount_amount === null || row.max_discount_amount === undefined ? null : Number(row.max_discount_amount),
      min_order_amount: Number(row.min_order_amount) || 0,
      max_uses: maxUses,
      max_uses_per_customer: Number(row.max_uses_per_customer ?? 1) || 1,
      used_count: usedCount,
      applies_to: appliesTo,
      applies_to_ids: ids,
      applies_to_names: names,
      first_order_only: Boolean(row.first_order_only),
      new_customers_only: Boolean(row.new_customers_only),
      vip_only: Boolean(row.vip_only),
      starts_at: row.starts_at ?? null,
      expires_at: row.expires_at ?? null,
      is_active: Boolean(row.is_active),
      auto_apply: Boolean(row.auto_apply),
      stackable: Boolean(row.stackable),
      combine_with_points: row.combine_with_points !== false,
      combine_with_referral: row.combine_with_referral !== false,
      campaign_name: row.campaign_name ? String(row.campaign_name) : null,
      created_at: row.created_at ?? "",
      status,
      status_label: DISCOUNT_STATUS_LABELS[status],
      type_label: DISCOUNT_TYPE_LABELS[type],
      applies_to_label: DISCOUNT_APPLIES_TO_LABELS[appliesTo]
    };
  });

  const { count: usedTodayCount, error: usedTodayError } = await supabase
    .from("discount_usage")
    .select("id", { count: "exact", head: true })
    .gte("used_at", dayStartISO(today))
    .lte("used_at", dayEndISO(today));
  if (usedTodayError) {
    throw new Error("آمار استفاده از کدهای تخفیف بارگذاری نشد؛ دوباره تلاش کنید.");
  }

  const range = jalaliMonthRange(today);
  let discountThisMonth = 0;
  if (range) {
    const { data: monthRows, error: monthError } = await supabase
      .from("discount_usage")
      .select("discount_amount")
      .gte("used_at", dayStartISO(range.start))
      .lt("used_at", dayStartISO(range.end));
    if (monthError) {
      throw new Error("آمار تخفیف این ماه بارگذاری نشد؛ دوباره تلاش کنید.");
    }
    discountThisMonth = ((monthRows ?? []) as { discount_amount: number | string }[]).reduce(
      (sum, row) => sum + (Number(row.discount_amount) || 0),
      0
    );
  }

  return {
    codes,
    products,
    categories,
    summary: {
      today,
      monthLabel: range ? `${jalaliMonths[range.jm - 1]} ${range.jy.toLocaleString("fa-IR", { useGrouping: false })}` : "ماه جاری",
      activeCount: codes.filter((code) => code.status === "active").length,
      usedToday: usedTodayCount ?? 0,
      discountThisMonth
    }
  };
}
