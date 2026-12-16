export const LOYALTY_TOMAN_PER_POINT = 100;
export const LOYALTY_TOMAN_PER_EARNED_POINT = 10000;

/**
 * سطح‌های وفاداری بر پایهٔ خرید خالصِ پرداخت‌شده. محاسبهٔ رسمی و مقدار امتیاز
 * روی سرور (توابع پایگاه‌داده) انجام می‌شود؛ این‌ها فقط برای نمایش و نوار پیشرفت‌اند.
 */
export type LoyaltyTier = "standard" | "silver" | "gold";

export const LOYALTY_SILVER_THRESHOLD = 5_000_000;
export const LOYALTY_GOLD_THRESHOLD = 15_000_000;

export const LOYALTY_TIER_LABELS: Record<LoyaltyTier, string> = {
  standard: "عادی",
  silver: "نقره‌ای",
  gold: "طلایی"
};

export const LOYALTY_TIER_MULTIPLIERS: Record<LoyaltyTier, number> = {
  standard: 1,
  silver: 1.25,
  gold: 1.5
};

/** ضریب امتیاز هر سطح به‌صورت متن فارسی (۱٫۲۵ برابر …). */
export function loyaltyMultiplierLabel(tier: LoyaltyTier): string {
  const multiplier = LOYALTY_TIER_MULTIPLIERS[tier];
  return multiplier === 1 ? "بدون ضریب" : `${multiplier.toLocaleString("fa-IR")} برابر`;
}

export function loyaltyTierForSpend(spend: number): LoyaltyTier {
  if (spend >= LOYALTY_GOLD_THRESHOLD) return "gold";
  if (spend >= LOYALTY_SILVER_THRESHOLD) return "silver";
  return "standard";
}

/** سطح بعدی و فاصله تا آن، برای نمایش پیشرفت در حساب مشتری. */
export function loyaltyNextTier(spend: number): { nextTier: LoyaltyTier | null; threshold: number | null; remaining: number } {
  const tier = loyaltyTierForSpend(spend);
  if (tier === "standard") {
    return { nextTier: "silver", threshold: LOYALTY_SILVER_THRESHOLD, remaining: Math.max(0, LOYALTY_SILVER_THRESHOLD - spend) };
  }
  if (tier === "silver") {
    return { nextTier: "gold", threshold: LOYALTY_GOLD_THRESHOLD, remaining: Math.max(0, LOYALTY_GOLD_THRESHOLD - spend) };
  }
  return { nextTier: null, threshold: null, remaining: 0 };
}

/** درصد پیشرفت از سطح فعلی تا سطح بعدی (۰ تا ۱۰۰). */
export function loyaltyTierProgressPercent(spend: number): number {
  const tier = loyaltyTierForSpend(spend);
  const { threshold } = loyaltyNextTier(spend);
  if (threshold === null) return 100;
  const floor = tier === "standard" ? 0 : LOYALTY_SILVER_THRESHOLD;
  const span = threshold - floor;
  if (span <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round(((spend - floor) / span) * 100)));
}