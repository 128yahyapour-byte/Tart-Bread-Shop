import { z } from "zod";
import {
  DISCOUNT_APPLIES_TO,
  DISCOUNT_CODE_PATTERN,
  DISCOUNT_TYPES,
  isDiscountDate,
  isDiscountTime
} from "@/lib/discount-codes";

/**
 * ورودی فرم مدیریت کد تخفیف: همان فیلدهایی که ثبت سفارش فروشگاه، سفارش تلفنی
 * و تأیید اشتراک هفتگی به آن‌ها توجه می‌کنند.
 */

const MAX_AMOUNT = 1_000_000_000;

function optionalInt(message: string, min: number, max: number) {
  return z
    .number({ invalid_type_error: message, required_error: message })
    .int(message)
    .min(min, message)
    .max(max, message)
    .nullable()
    .optional();
}

const dateField = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || isDiscountDate(value), message)
    .optional()
    .default("");

const timeField = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || isDiscountTime(value), message)
    .optional()
    .default("");

export const discountInputSchema = z
  .object({
    code: z
      .string({
        required_error: "کد تخفیف را وارد کنید.",
        invalid_type_error: "کد تخفیف را وارد کنید."
      })
      .trim()
      .min(3, "کد تخفیف باید دست‌کم ۳ نویسه باشد.")
      .max(50, "کد تخفیف حداکثر ۵۰ نویسه است.")
      .transform((value) => value.toUpperCase())
      .refine(
        (value) => DISCOUNT_CODE_PATTERN.test(value),
        "کد تخفیف فقط حروف انگلیسی، عدد، خط تیره یا زیرخط می‌پذیرد."
      ),
    title: z.string().trim().max(255, "عنوان طولانی است؛ حداکثر ۲۵۵ نویسه.").optional().or(z.literal("")),
    description: z.string().trim().max(1000, "توضیح طولانی است؛ حداکثر ۱۰۰۰ نویسه.").optional().or(z.literal("")),
    type: z.enum(DISCOUNT_TYPES, { errorMap: () => ({ message: "نوع تخفیف را انتخاب کنید." }) }),
    value: z
      .number({
        required_error: "مقدار تخفیف را وارد کنید.",
        invalid_type_error: "مقدار تخفیف را وارد کنید."
      })
      .int("مقدار تخفیف باید عدد صحیح باشد.")
      .min(1, "مقدار تخفیف باید دست‌کم ۱ باشد.")
      .max(MAX_AMOUNT, "مقدار تخفیف بیش از حد مجاز است."),
    maxDiscountAmount: optionalInt("سقف تخفیف باید عدد صحیح و دست‌کم ۱ باشد.", 1, MAX_AMOUNT),
    minOrderAmount: optionalInt("حداقل مبلغ سفارش باید عدد صحیح باشد.", 0, MAX_AMOUNT),
    maxUses: optionalInt("سقف کل استفاده باید عدد صحیح و دست‌کم ۱ باشد.", 1, 1_000_000),
    maxUsesPerCustomer: optionalInt("سقف استفادهٔ هر مشتری باید عدد صحیح و دست‌کم ۱ باشد.", 1, 1000),
    appliesTo: z.enum(DISCOUNT_APPLIES_TO, { errorMap: () => ({ message: "محدودهٔ اعتبار کد را انتخاب کنید." }) }),
    appliesToIds: z
      .array(z.string().uuid("محصول یا دستهٔ انتخاب‌شده معتبر نیست."), {
        invalid_type_error: "محصول یا دستهٔ انتخاب‌شده معتبر نیست."
      })
      .max(500, "تعداد محصولات یا دسته‌های انتخابی بیش از حد مجاز است.")
      .optional()
      .default([]),
    firstOrderOnly: z.boolean().optional().default(false),
    newCustomersOnly: z.boolean().optional().default(false),
    vipOnly: z.boolean().optional().default(false),
    startsDate: dateField("تاریخ شروع معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
    startsTime: timeField("ساعت شروع معتبر نیست؛ ساعت را دوباره انتخاب کنید."),
    expiresDate: dateField("تاریخ پایان معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
    expiresTime: timeField("ساعت پایان معتبر نیست؛ ساعت را دوباره انتخاب کنید."),
    isActive: z.boolean().optional().default(true),
    autoApply: z.boolean().optional().default(false),
    stackable: z.boolean().optional().default(false),
    combineWithPoints: z.boolean().optional().default(true),
    combineWithReferral: z.boolean().optional().default(true)
  })
  .superRefine((value, ctx) => {
    if (value.type === "percent" && value.value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "درصد تخفیف باید بین ۱ تا ۱۰۰ باشد."
      });
    }
    if (value.appliesTo !== "all" && value.appliesToIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["appliesToIds"],
        message: value.appliesTo === "product" ? "دست‌کم یک محصول را انتخاب کنید." : "دست‌کم یک دسته را انتخاب کنید."
      });
    }
  });

export type DiscountInput = z.infer<typeof discountInputSchema>;

/** ساخت ISO به وقت تهران از تاریخ و ساعت فرم؛ خالی یعنی بدون مرز */
export function buildTehranISO(date: string, time: string, endOfDay = false): string | null {
  if (!date) return null;
  const clock = time || (endOfDay ? "23:59" : "00:00");
  const seconds = endOfDay && !time ? "59" : "00";
  return `${date}T${clock}:${seconds}+03:30`;
}

/** تبدیل ورودی فرم به ستون‌های جدول discount_codes */
export function discountColumns(input: DiscountInput) {
  return {
    code: input.code,
    title: input.title ? input.title : null,
    description: input.description ? input.description : null,
    type: input.type,
    value: input.value,
    max_discount_amount: input.maxDiscountAmount ?? null,
    min_order_amount: input.minOrderAmount ?? 0,
    max_uses: input.maxUses ?? null,
    max_uses_per_customer: input.maxUsesPerCustomer ?? 1,
    applies_to: input.appliesTo,
    applies_to_ids: input.appliesTo === "all" ? [] : [...new Set(input.appliesToIds)],
    first_order_only: input.firstOrderOnly,
    new_customers_only: input.newCustomersOnly,
    vip_only: input.vipOnly,
    starts_at: buildTehranISO(input.startsDate, input.startsTime, false),
    expires_at: buildTehranISO(input.expiresDate, input.expiresTime, true),
    is_active: input.isActive,
    auto_apply: input.autoApply,
    stackable: input.stackable,
    combine_with_points: input.combineWithPoints,
    combine_with_referral: input.combineWithReferral
  };
}
