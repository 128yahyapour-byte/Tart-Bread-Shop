import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * ارسال پیامک از طریق کاوه‌نگار. اگر کلید تنظیم نشده باشد، تلاش در
 * sms_log با وضعیت skipped ثبت می‌شود و ارسال در محیط توسعه (با متغیر
 * ALLOW_DEV_OTP=1) کد را در پاسخ برمی‌گرداند — هرگز در محیط واقعی.
 */
export async function sendSms(phone: string, message: string): Promise<{ sent: boolean; providerRef?: string }> {
  const supabase = getSupabaseAdmin();
  if (!env.kavenegarApiKey) {
    if (supabase) {
      await supabase.from("sms_log").insert({
        phone,
        message,
        template: "otp",
        status: "skipped",
        provider: "none"
      });
    }
    return { sent: false };
  }
  try {
    const url = `https://api.kavenegar.com/v1/${env.kavenegarApiKey}/sms/send.json?receptor=${encodeURIComponent(phone)}&message=${encodeURIComponent(message)}`;
    const response = await fetch(url, { method: "GET" });
    const json = (await response.json().catch(() => null)) as { return?: { status?: number; message?: string } } | null;
    const ok = response.ok && json?.return?.status === 200;
    if (supabase) {
      await supabase.from("sms_log").insert({
        phone,
        message,
        template: "otp",
        status: ok ? "sent" : "failed",
        provider: "kavenegar",
        provider_ref: json?.return?.message ?? null
      });
    }
    return { sent: ok };
  } catch {
    if (supabase) {
      await supabase.from("sms_log").insert({
        phone,
        message,
        template: "otp",
        status: "failed",
        provider: "kavenegar"
      });
    }
    return { sent: false };
  }
}

export const allowDevOtp = (): boolean =>
  process.env.ALLOW_DEV_OTP === "1" && process.env.NODE_ENV !== "production";
