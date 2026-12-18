import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";
import { sendSms } from "@/lib/auth/sms";
import { tehranToday } from "@/lib/admin/tehran";
import {
  B2B_APPROVED_REQUEST_STATUSES,
  b2bWeeklyReminderMessage,
  type ApprovedB2BBuyer
} from "@/lib/b2b-weekly-shared";

export * from "@/lib/b2b-weekly-shared";

/**
 * ابزارهای سرور سفارش هفتگی خریداران عمدهٔ B2B: بررسی تأیید خریدار و اجرای
 * روزانهٔ ساخت پیش‌نویس‌ها و پیامک یادآوری.
 */

/**
 * خریدار تأییدشده: ابتدا حساب خریدار عمدهٔ همین مشتری (b2b_buyers) را می‌بینیم؛
 * اگر حساب تازه‌ای ثبت نشده باشد، درخواست عمده‌فروشی پذیرفته‌شده با همان شمارهٔ
 * موبایل هم تأییدشده به حساب می‌آید.
 */
export async function loadApprovedB2BBuyer(
  supabase: DbClient,
  customer: { id: string; phone: string; fullName: string }
): Promise<ApprovedB2BBuyer | null> {
  const { data: account, error: accountError } = await supabase
    .from("b2b_buyers")
    .select("business_name, phone, status")
    .eq("customer_id", customer.id)
    .maybeSingle();
  if (accountError) throw new Error("بررسی تأیید خریدار عمده انجام نشد؛ دوباره تلاش کنید.");
  if (account) {
    if (account.status !== "approved") return null;
    return {
      businessName: String(account.business_name ?? ""),
      contactName: customer.fullName,
      phone: String(account.phone ?? customer.phone)
    };
  }

  const { data: request, error: requestError } = await supabase
    .from("b2b_requests")
    .select("business_name, contact_name, phone, status")
    .eq("phone", customer.phone)
    .in("status", [...B2B_APPROVED_REQUEST_STATUSES])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (requestError) throw new Error("بررسی تأیید خریدار عمده انجام نشد؛ دوباره تلاش کنید.");
  if (!request) return null;
  return {
    businessName: String(request.business_name ?? ""),
    contactName: String(request.contact_name ?? customer.fullName),
    phone: String(request.phone ?? customer.phone)
  };
}

export interface DailyB2BWeeklyResult {
  ok: boolean;
  created: number;
  reminded: number;
  message: string;
}

/**
 * اجرای روزانه: پیش‌نویس‌های عقب‌افتاده منقضی، پیش‌نویس‌های تازهٔ دو هفته ساخته
 * و برای پیش‌نویس‌های فردا/امروز پیامک یادآوری یک‌باره فرستاده می‌شود.
 */
export async function runDailyB2BWeeklyOrderDrafts(today = tehranToday()): Promise<DailyB2BWeeklyResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, created: 0, reminded: 0, message: "پایگاه‌داده متصل نیست." };

  const { data, error } = await supabase.rpc("run_daily_b2b_weekly_order_drafts", { p_today: today });
  if (error || !data?.ok) {
    return {
      ok: false,
      created: Number(data?.created ?? 0),
      reminded: 0,
      message: error?.message ?? "ساخت پیش‌نویس‌های سفارش هفتگی عمده انجام نشد."
    };
  }

  const created = Number(data.created ?? 0);
  const reminders = Array.isArray(data.reminders) ? data.reminders : [];
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
  let reminded = 0;

  for (const entry of reminders as Record<string, unknown>[]) {
    const draftId = typeof entry.draftId === "string" ? entry.draftId : "";
    const phone = typeof entry.phone === "string" ? entry.phone : "";
    if (!draftId || !phone) continue;
    try {
      const result = await sendSms(
        phone,
        b2bWeeklyReminderMessage({
          businessName: String(entry.businessName ?? ""),
          bakeryName: String(entry.bakeryName ?? ""),
          deliveryDate: String(entry.deliveryDate ?? ""),
          deliverySlot: String(entry.deliverySlot ?? ""),
          siteUrl
        }),
        "b2b_weekly"
      );
      if (result.sent) {
        await supabase
          .from("b2b_weekly_order_drafts")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", draftId)
          .is("reminder_sent_at", null);
        reminded += 1;
      }
    } catch {
      // خطای پیامک نباید ساخت پیش‌نویس‌های دیگر را متوقف کند.
    }
  }

  return {
    ok: true,
    created,
    reminded,
    message: `پیش‌نویس‌های سفارش هفتگی عمده: ${created.toLocaleString("fa-IR")} ساخته و ${reminded.toLocaleString("fa-IR")} یادآوری فرستاده شد.`
  };
}
