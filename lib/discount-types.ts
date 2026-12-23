import { faNumber, formatToman } from "@/lib/money";

/** انواع کد تخفیف که موتور تخفیف روی سرور و صفحه‌ها می‌شناسد */
export const DISCOUNT_TYPES = ["percent", "fixed", "free_delivery", "bogo", "tier", "welcome"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const DISCOUNT_TYPE_LABELS: Record<string, string> = {
  percent: "درصدی",
  fixed: "مبلغ ثابت",
  free_delivery: "پیک رایگان",
  bogo: "بخر و ببر",
  tier: "تخفیف پله‌ای",
  welcome: "هدیهٔ خوش‌آمد"
};

export const DISCOUNT_TYPE_HINTS: Record<string, string> = {
  percent: "درصدی از جمع اقلام مشمول کد",
  fixed: "مبلغ ثابت از جمع سفارش",
  free_delivery: "هزینهٔ ارسال با پیک صفر می‌شود",
  bogo: "با خرید چند عدد، چند عدد رایگان می‌شود",
  tier: "با رسیدن تعداد هر نان به پله، درصد بیشتری تخفیف می‌گیرد",
  welcome: "مبلغ هدیه برای اولین سفارش مشتری"
};

export function discountTypeLabel(type?: string | null): string {
  return (type && DISCOUNT_TYPE_LABELS[type]) || "تخفیف";
}

export function discountTypeHint(type?: string | null): string {
  return (type && DISCOUNT_TYPE_HINTS[type]) || "";
}

export type DiscountRuleInfo = {
  type?: string | null;
  value?: number | null;
  buy_qty?: number | null;
  free_qty?: number | null;
  tier_rules?: unknown;
};

/** پله‌های تخفیف پله‌ای را از jsonb به آرایهٔ مرتب تبدیل می‌کند. */
export function discountTiers(discount: DiscountRuleInfo | null | undefined): { minQty: number; percent: number }[] {
  if (!discount || !Array.isArray(discount.tier_rules)) return [];
  const tiers: { minQty: number; percent: number }[] = [];
  for (const entry of discount.tier_rules) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { minQty?: unknown; percent?: unknown };
    const minQty = Number(row.minQty);
    const percent = Number(row.percent);
    if (!Number.isFinite(minQty) || !Number.isFinite(percent)) continue;
    if (!Number.isInteger(minQty) || minQty < 1 || percent <= 0) continue;
    tiers.push({ minQty: Math.trunc(minQty), percent });
  }
  return tiers.sort((a, b) => a.minQty - b.minQty);
}

/** شرح فارسی کوتاه نوع تخفیف برای سبد، تسویه، سفارش و پنل */
export function discountRuleText(discount: DiscountRuleInfo | null | undefined): string {
  if (!discount) return "";
  switch (discount.type) {
    case "percent":
      return `${faNumber(Number(discount.value ?? 0))}٪ تخفیف`;
    case "fixed":
      return `${formatToman(Number(discount.value ?? 0), false)} تومان تخفیف`;
    case "free_delivery":
      return "پیک رایگان — هزینهٔ ارسال صفر می‌شود";
    case "bogo":
      return `بخر ${faNumber(Number(discount.buy_qty ?? 0))}، ${faNumber(Number(discount.free_qty ?? 0))} رایگان`;
    case "tier": {
      const tiers = discountTiers(discount);
      if (!tiers.length) return "تخفیف پله‌ای بر اساس تعداد";
      return `تخفیف پله‌ای: ${tiers.map((tier) => `${faNumber(tier.minQty)} عدد ${faNumber(tier.percent)}٪`).join(" · ")}`;
    }
    case "welcome":
      return `هدیهٔ خوش‌آمد اولین سفارش — ${formatToman(Number(discount.value ?? 0), false)} تومان`;
    default:
      return "";
  }
}
