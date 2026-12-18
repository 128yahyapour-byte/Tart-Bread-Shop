/**
 * کد معرفی دوستان — مقدارها فقط برای نمایش‌اند؛ محاسبهٔ تخفیف و پاداش روی
 * سرور (توابع پایگاه‌داده) انجام می‌شود.
 */
export const REFERRAL_DISCOUNT_TOMAN = 50_000;
export const REFERRAL_REWARD_POINTS = 500;
export const REFERRAL_REWARD_TOMAN = 50_000;
export const REFERRAL_CODE_MAX_LENGTH = 30;

export function normalizeReferralCode(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .slice(0, REFERRAL_CODE_MAX_LENGTH);
}

/** تخمین نمایشی تخفیف معرفی روی مبلغ در دسترس (پس از تخفیف کد تخفیف). */
export function referralDiscountForSubtotal(subtotal: number, available?: number): number {
  const cap = available === undefined ? Math.max(0, subtotal) : Math.max(0, available);
  return Math.min(REFERRAL_DISCOUNT_TOMAN, Math.max(0, Math.min(subtotal, cap)));
}

export const REFERRAL_STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار اولین سفارش",
  applied: "سفارش ثبت‌شده — در انتظار پرداخت",
  rewarded: "پاداش پرداخت شد",
  cancelled: "لغوشده"
};
