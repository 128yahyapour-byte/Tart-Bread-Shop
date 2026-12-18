import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";

async function logSms(supabase: ReturnType<typeof getSupabaseAdmin>, values: Record<string, unknown>): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from("sms_log").insert(values);
  } catch {
    // پیامک نباید به‌خاطر در دسترس نبودن جدول گزارش، مسیر سفارش یا ورود را متوقف کند.
  }
}

/**
 * ارسال پیامک از طریق کاوه‌نگار. اگر کلید تنظیم نشده باشد، تلاش در
 * sms_log با وضعیت skipped ثبت می‌شود و ارسال در محیط توسعه (با متغیر
 * ALLOW_DEV_OTP=1) کد را در پاسخ برمی‌گرداند — هرگز در محیط واقعی.
 */
export async function sendSms(
  phone: string,
  message: string,
  template: "otp" | "order_status" | "manual" | "subscription" | "waitlist" | "review_reminder" | "wholesale_reminder" | "b2b_weekly" = "otp"
): Promise<{ sent: boolean; providerRef?: string }> {
  const supabase = getSupabaseAdmin();
  const loggedMessage = template === "otp" ? message.replace(/\d{6}/g, "••••••") : message;
  if (!env.kavenegarApiKey) {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "skipped", provider: "none" });
    return { sent: false };
  }
  try {
    const response = await fetch(`https://api.kavenegar.com/v1/${env.kavenegarApiKey}/sms/send.json`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ receptor: phone, message }),
      signal: AbortSignal.timeout(15000)
    });
    const json = (await response.json().catch(() => null)) as {
      return?: { status?: number; message?: string };
      entries?: { messageid?: number | string }[];
    } | null;
    const ok = response.ok && json?.return?.status === 200;
    await logSms(supabase, {
      phone,
      message: loggedMessage,
      template,
      status: ok ? "sent" : "failed",
      provider: "kavenegar",
      provider_ref: json?.entries?.[0]?.messageid?.toString() ?? json?.return?.message ?? null
    });
    return { sent: ok };
  } catch {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "failed", provider: "kavenegar" });
    return { sent: false };
  }
}

/**
 * تا زمانی که پنل پیامکی متصل نیست، کد ورود/بازیابی برای تست در پاسخ برمی‌گردد
 * (حالت تست پروژه)؛ با تنظیم KAVENEGAR_API_KEY دیگر کد در پاسخ نمایش داده نمی‌شود.
 * ALLOW_DEV_OTP=1 هم در محیط توسعه/تولید نمایش کد را مجاز می‌کند.
 */
export const allowDevOtp = (): boolean =>
  !env.kavenegarApiKey || process.env.ALLOW_DEV_OTP === "1";
