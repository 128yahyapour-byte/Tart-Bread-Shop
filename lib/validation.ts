import { z } from "zod";
import { isValidPhone, normalizePhone } from "@/lib/auth/otp";

/** شمارهٔ موبایل ایران: ۰۹xxxxxxxxx */
export const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine(isValidPhone, "شمارهٔ موبایل معتبر نیست؛ با ۰۹ شروع شود و ۱۱ رقم باشد.");

/* ارقام فارسی/عربی هم پذیرفته می‌شوند تا کد پیامکی با صفحه‌کلید فارسی هم تأیید شود */
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export const otpSchema = z
  .string()
  .transform((v) =>
    v
      .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
      .replace(/[^0-9]/g, "")
  )
  .refine((v) => /^\d{6}$/.test(v), "کد ۶ رقمی را کامل وارد کنید.");

/** سیاست رمز مدیر: حداقل ۱۰ نویسه، یک حرف بزرگ، یک کوچک، یک رقم، یک نماد */
export const adminPasswordSchema = z
  .string()
  .min(10, "رمز عبور باید حداقل ۱۰ نویسه باشد.")
  .refine((v) => /[A-Z]/.test(v), "رمز باید حداقل یک حرف بزرگ انگلیسی داشته باشد.")
  .refine((v) => /[a-z]/.test(v), "رمز باید حداقل یک حرف کوچک انگلیسی داشته باشد.")
  .refine((v) => /\d/.test(v), "رمز باید حداقل یک رقم داشته باشد.")
  .refine((v) => /[^A-Za-z0-9]/.test(v), "رمز باید حداقل یک نماد (مثل !@#) داشته باشد.");

/** رمز مشتری: حداقل ۸ نویسه */
export const customerPasswordSchema = z
  .string()
  .min(8, "رمز عبور باید حداقل ۸ نویسه باشد.");

export const profileSchema = z.object({
  full_name: z.string().min(2, "نام باید حداقل ۲ نویسه باشد.").max(255),
  email: z.string().email("نشانی ایمیل معتبر نیست.").optional().or(z.literal("")),
  birthday: z.string().optional().or(z.literal("")),
  gender: z.enum(["male", "female", "other"]).optional().or(z.literal("")),
  marketing_optin: z.boolean().optional()
});

export const addressSchema = z.object({
  title: z.string().max(100).optional().or(z.literal("")),
  full_address: z.string().min(10, "نشانی کامل را وارد کنید (حداقل ۱۰ نویسه)."),
  city: z.string().max(100).optional().or(z.literal("")),
  recipient_name: z.string().max(255).optional().or(z.literal("")),
  recipient_phone: z.string().max(20).optional().or(z.literal("")),
  is_default: z.boolean().optional()
});

/** ترجمهٔ پیام‌های پیش‌فرض انگلیسی zod به فارسی */
const ZOD_DEFAULT_MESSAGES: Record<string, string> = {
  Required: "این بخش الزامی است.",
  "Invalid input": "مقدار واردشده معتبر نیست.",
  "Invalid email": "نشانی ایمیل معتبر نیست.",
  "Invalid uuid": "شناسهٔ واردشده معتبر نیست.",
  "Invalid url": "نشانی معتبر نیست.",
  "Invalid date": "تاریخ معتبر نیست."
};

export function zodFirstError(error: z.ZodError, fallback = "ورودی نامعتبر است."): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  const message = issue.message ?? "";
  if (/[\u0600-\u06FF]/.test(message)) return message;
  if (ZOD_DEFAULT_MESSAGES[message]) return ZOD_DEFAULT_MESSAGES[message];
  if (/^Expected .*, received null/i.test(message) || /^Required/i.test(message)) return "این بخش الزامی است.";
  return fallback;
}
