import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendSms } from "@/lib/auth/sms";
import { sendWebPushToCustomer } from "@/lib/web-push";
import { formatJalali } from "@/lib/jalali";
import { tehranToday } from "@/lib/admin/tehran";
import {
  subscriptionCadenceOf,
  subscriptionCadenceLabel,
  subscriptionCadencePeriodLabel,
  type SubscriptionCadence
} from "@/lib/subscription-cadence";

/**
 * اشتراک نان (هفتگی و ماهانه): ابزارهای مشترک صفحه‌ها و APIها.
 *
 * مشتری یک سبد نان، روز هفته، بازه و روش تحویل را ذخیره می‌کند. در روز انتخاب‌شده
 * یک «پیش‌نویس سفارش» ساخته می‌شود (جدول bread_subscription_drafts) و پیامک
 * یادآوری به شمارهٔ مشتری می‌رود. تأیید پیش‌نویس، سفارش واقعی را از همان مسیر
 * تراکنشی فروشگاه می‌سازد تا موجودی، ظرفیت بازه و کد تخفیف روی سرور بررسی شوند.
 */

/** روز هفته به ترتیب اشتراک: ۰ شنبه … ۶ جمعه */
export const SUBSCRIPTION_WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"] as const;

export type SubscriptionStatus = "active" | "paused" | "cancelled";
export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "فعال",
  paused: "موقتاً متوقف",
  cancelled: "لغوشده"
};

export type SubscriptionDraftStatus = "pending" | "ordered" | "skipped" | "cancelled";
export const SUBSCRIPTION_DRAFT_STATUS_LABELS: Record<SubscriptionDraftStatus, string> = {
  pending: "در انتظار تأیید",
  ordered: "سفارش ثبت شد",
  skipped: "این هفته رد شد",
  cancelled: "لغو شد"
};

/** برچسب وضعیت پیش‌نویس با توجه به دورهٔ اشتراک (هفته/ماه) */
export function subscriptionDraftStatusLabel(status: string, cadence: unknown = "weekly"): string {
  if (status === "skipped") return `این ${subscriptionCadencePeriodLabel(cadence)} رد شد`;
  return SUBSCRIPTION_DRAFT_STATUS_LABELS[status as keyof typeof SUBSCRIPTION_DRAFT_STATUS_LABELS] ?? status;
}

export const WEEKDAY_SHORT_SLOTS: Record<string, string> = {
  "صبح (۶ تا ۱۱)": "صبح",
  "ظهر (۱۱ تا ۱۶)": "ظهر",
  "عصر (۱۶ تا ۲۱)": "عصر"
};

/** جابه‌جایی تاریخ میلادی (YYYY-MM-DD) به تعداد روز */
export function shiftDate(date: string, offset: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + offset, 12));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

/** روز هفتهٔ تاریخ با شمارش اشتراک (۰ شنبه … ۶ جمعه) */
export function subscriptionWeekdayOfDate(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
  return (dow + 1) % 7;
}

/** نخستین روز با این روز هفته از تاریخ داده‌شده به بعد */
export function nextSubscriptionDate(weekday: number, fromDate: string): string {
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = shiftDate(fromDate, offset);
    if (subscriptionWeekdayOfDate(candidate) === weekday) return candidate;
  }
  return fromDate;
}

/**
 * نخستین تاریخ با این روز ماه از تاریخ داده‌شده به بعد؛ ماه‌هایی که این روز را
 * ندارند (مثلاً ۳۱ در ماه ۳۰روزه) رد می‌شوند و سفارشی برایشان ساخته نمی‌شود.
 */
export function nextMonthlySubscriptionDate(dayOfMonth: number, fromDate: string): string {
  const day = Math.max(1, Math.min(31, Math.floor(Number(dayOfMonth)) || 1));
  const [year, month] = fromDate.split("-").map(Number);
  if (!year || !month) return fromDate;
  for (let offset = 0; offset < 24; offset += 1) {
    const monthStart = new Date(Date.UTC(year, month - 1 + offset, 1, 12));
    const targetYear = monthStart.getUTCFullYear();
    const targetMonth = monthStart.getUTCMonth() + 1;
    const daysInMonth = new Date(Date.UTC(targetYear, targetMonth, 0, 12)).getUTCDate();
    if (day > daysInMonth) continue;
    const candidate = `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (candidate >= fromDate) return candidate;
  }
  return fromDate;
}

export function weekdayLabel(weekday: number): string {
  return SUBSCRIPTION_WEEKDAYS[weekday] ?? "—";
}

export function subscriptionSlotLabel(slot: string): string {
  return WEEKDAY_SHORT_SLOTS[slot] ?? slot;
}

export function draftReminderMessage(deliveryDate: string, siteUrl: string, cadence: unknown = "weekly"): string {
  const dateLabel = formatJalali(`${deliveryDate}T12:00:00+03:30`, true);
  return `سفارش اشتراک ${subscriptionCadenceLabel(cadence)} ${dateLabel} آمادهٔ تأیید است: ${siteUrl}/account/subscriptions`;
}

export interface DailyDraftResult {
  ok: boolean;
  created: number;
  skipped: number;
  message: string;
}

/**
 * ساخت پیش‌نویس‌های امروز برای اشتراک‌های فعال همان روز هفته.
 * تابع پایگاه‌داده یکتاست، پس اجرای دوباره در یک روز ردیف تازه نمی‌سازد.
 * برای هر پیش‌نویس تازه، پیامک یادآوری و اعلان درون‌سایتی برای مشتری ثبت می‌شود.
 */
export async function runDailySubscriptionDrafts(today = tehranToday()): Promise<DailyDraftResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, created: 0, skipped: 0, message: "پایگاه‌داده متصل نیست." };

  const { data, error } = await supabase.rpc("run_daily_bread_subscription_drafts", { p_today: today });
  if (error || !Array.isArray(data)) {
    return { ok: false, created: 0, skipped: 0, message: error?.message ?? "ساخت پیش‌نویس‌های اشتراک انجام نشد." };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
  const entries = data as {
    draftId: string;
    subscriptionId: string;
    customerId?: string;
    status: string;
    deliveryDate: string;
    cadence?: string;
    customerName?: string;
    phone?: string;
  }[];

  let created = 0;
  let skipped = 0;
  for (const entry of entries) {
    if (entry.status === "skipped") {
      skipped += 1;
      continue;
    }
    created += 1;
    const cadence = subscriptionCadenceOf(entry.cadence);
    const cadenceLabel = subscriptionCadenceLabel(cadence);
    const dateLabel = formatJalali(`${entry.deliveryDate}T12:00:00+03:30`, true);
    const title = `پیش‌نویس سفارش اشتراک ${cadenceLabel} آمادهٔ تأیید است`;
    const body = `روز ${dateLabel}؛ پیش از پرداخت آن را بازبینی یا تغییر دهید.`;
    if (entry.customerId) {
      try {
        await supabase.from("notifications").insert({
          user_type: "customer",
          user_id: entry.customerId,
          type: "bread_subscription",
          title,
          body,
          link: "/account/subscriptions",
          priority: "normal"
        });
      } catch {
        // خطای اعلان درون‌برنامه‌ای نباید ساخت پیش‌نویس‌های دیگر را متوقف کند.
      }
      try {
        await sendWebPushToCustomer(
          entry.customerId,
          {
            title,
            body,
            link: "/account/subscriptions",
            tag: `subscription-draft-${entry.draftId}`
          },
          supabase
        );
      } catch {
        // خطای اعلان فشاری نباید ساخت پیش‌نویس‌های دیگر را متوقف کند.
      }
    }
    if (entry.phone) {
      try {
        await sendSms(entry.phone, draftReminderMessage(entry.deliveryDate, siteUrl, cadence), "subscription");
      } catch {
        // خطای پیامک نباید اعلان فشاری یا ساخت پیش‌نویس‌های دیگر را متوقف کند.
      }
    }
  }

  return {
    ok: true,
    created,
    skipped,
    message: `پیش‌نویس‌های امروز: ${created.toLocaleString("fa-IR")} ساخته شد و ${skipped.toLocaleString("fa-IR")} دوره رد شد.`
  };
}

/** پیام خطای فارسی برای اقدام‌های اشتراک */
export function subscriptionActionMessage(error: string): string {
  if (error.includes("subscription:not_found")) return "اشتراک پیدا نشد یا دیگر در دسترس نیست.";
  if (error.includes("subscription:one_open")) return "شما یک اشتراک فعال دارید؛ برای ساخت اشتراک تازه، اول اشتراک فعلی را لغو کنید.";
  if (error.includes("subscription:items_required")) return "حداقل یک نان برای اشتراک انتخاب کنید.";
  if (error.includes("subscription:product_unavailable")) return "یکی از نان‌های انتخابی دیگر در فروشگاه فعال نیست.";
  if (error.includes("subscription:zone_required")) return "برای ارسال با پیک، محدودهٔ ارسال را انتخاب کنید.";
  if (error.includes("subscription:address_required")) return "نشانی کامل تحویل را وارد کنید.";
  if (error.includes("subscription:invalid_weekday")) return "روز هفتهٔ اشتراک معتبر نیست.";
  if (error.includes("subscription:invalid_slot")) return "بازهٔ تحویل معتبر نیست.";
  if (error.includes("subscription:invalid_method")) return "روش تحویل معتبر نیست.";
  return "ذخیرهٔ اشتراک انجام نشد؛ دوباره تلاش کنید.";
}
