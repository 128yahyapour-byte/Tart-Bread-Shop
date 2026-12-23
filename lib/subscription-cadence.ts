/** دورهٔ اشتراک نان: هفتگی (روز هفته) یا ماهانه (روز ماه) */
export const SUBSCRIPTION_CADENCES = ["weekly", "monthly"] as const;
export type SubscriptionCadence = (typeof SUBSCRIPTION_CADENCES)[number];

/** برچسب عمومی دوره برای عنوان‌ها و پیام‌ها */
export const SUBSCRIPTION_CADENCE_LABELS: Record<SubscriptionCadence, string> = {
  weekly: "هفتگی",
  monthly: "ماهانه"
};

/** برچسب انتخاب دوره در فرم ساخت */
export const SUBSCRIPTION_CADENCE_CHOICE_LABELS: Record<SubscriptionCadence, string> = {
  weekly: "هفته‌ای",
  monthly: "ماهانه"
};

/** واحد زمان هر دوره برای متن‌های فارسی */
export const SUBSCRIPTION_CADENCE_PERIOD_LABELS: Record<SubscriptionCadence, string> = {
  weekly: "هفته",
  monthly: "ماه"
};

export function subscriptionCadenceOf(value: unknown): SubscriptionCadence {
  return value === "monthly" ? "monthly" : "weekly";
}

export function subscriptionCadenceLabel(value: unknown): string {
  return SUBSCRIPTION_CADENCE_LABELS[subscriptionCadenceOf(value)];
}

export function subscriptionCadenceChoiceLabel(value: unknown): string {
  return SUBSCRIPTION_CADENCE_CHOICE_LABELS[subscriptionCadenceOf(value)];
}

export function subscriptionCadencePeriodLabel(value: unknown): string {
  return SUBSCRIPTION_CADENCE_PERIOD_LABELS[subscriptionCadenceOf(value)];
}
