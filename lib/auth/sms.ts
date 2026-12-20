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

/** آیا زیرساخت پیامک فراپیامک کامل پیکربندی شده است؟ */
export function isSmsConfigured(): boolean {
  return Boolean(env.farapayamakUsername && env.farapayamakPassword && env.farapayamakSender);
}

/**
 * ارسال پیامک از طریق زیرساخت فراپیامک (پنل payamak-panel):
 * POST https://rest.payamak-panel.com/api/SendSMS/SendSMS با نام کاربری و
 * رمز پنل و شمارهٔ خط فرستنده. اگر پیکربندی ناقص باشد، تلاش در sms_log با
 * وضعیت skipped ثبت می‌شود و ارسال در محیط توسعه (با متغیر ALLOW_DEV_OTP=1)
 * کد را در پاسخ برمی‌گرداند — هرگز در محیط واقعی.
 */
export async function sendSms(
  phone: string,
  message: string,
  template: "otp" | "order_status" | "manual" | "subscription" | "waitlist" | "review_reminder" | "wholesale_reminder" | "b2b_weekly" = "otp"
): Promise<{ sent: boolean; providerRef?: string }> {
  const supabase = getSupabaseAdmin();
  const loggedMessage = template === "otp" ? message.replace(/\d{6}/g, "••••••") : message;
  if (!isSmsConfigured()) {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "skipped", provider: "none" });
    return { sent: false };
  }
  try {
    const response = await fetch("https://rest.payamak-panel.com/api/SendSMS/SendSMS", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        username: env.farapayamakUsername,
        password: env.farapayamakPassword,
        to: phone,
        from: env.farapayamakSender,
        text: message,
        isflash: "false"
      }),
      signal: AbortSignal.timeout(15000)
    });
    const json = (await response.json().catch(() => null)) as {
      RetStatus?: number | string;
      StrRetStatus?: string;
      Value?: string | number;
    } | null;
    /* RetStatus 1 یعنی «Ok»؛ Value شناسهٔ رهگیری پیامک است */
    const ok = response.ok && Number(json?.RetStatus ?? 0) === 1;
    await logSms(supabase, {
      phone,
      message: loggedMessage,
      template,
      status: ok ? "sent" : "failed",
      provider: "farapayamak",
      provider_ref: ok ? String(json?.Value ?? "") : (json?.StrRetStatus ?? null)
    });
    return { sent: ok, providerRef: ok ? String(json?.Value ?? "") : undefined };
  } catch {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "failed", provider: "farapayamak" });
    return { sent: false };
  }
}

/**
 * تا زمانی که پنل پیامکی متصل نیست، کد ورود/بازیابی برای تست در پاسخ برمی‌گردد
 * (حالت تست پروژه)؛ با تنظیم FARAPAYAMAK_* دیگر کد در پاسخ نمایش داده نمی‌شود.
 * ALLOW_DEV_OTP=1 هم در محیط توسعه/تولید نمایش کد را مجاز می‌کند.
 */
export const allowDevOtp = (): boolean => !isSmsConfigured() || process.env.ALLOW_DEV_OTP === "1";
