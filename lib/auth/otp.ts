import { randomInt } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const OTP_TTL_SECONDS = 120; // ۲ دقیقه
const RATE_LIMIT_PER_MINUTE = 3; // حداکثر ۳ کد در دقیقه برای هر شماره
const MAX_ATTEMPTS = 5;

/** نرمال‌سازی ارقام فارسی/عربی و فاصله‌ها */
export function normalizePhone(input: string): string {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  const normalized = String(input ?? "")
    .replace(/[۰-۹]/g, (d) => String(faDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arDigits.indexOf(d)))
    .replace(/[\s-()]/g, "")
    .trim();
  return normalized.replace(/^\+98/, "0").replace(/^0098/, "0").replace(/^98(?=9)/, "0");
}

export function isValidPhone(phone: string): boolean {
  return /^09\d{9}$/.test(phone);
}

export interface OtpResult {
  ok: boolean;
  message: string;
}

export type OtpPurpose = "login" | "reset_password" | "admin_reset_password" | "bakery_login" | "courier_login";

/** ساخت و ذخیرهٔ کد OTP با محدودیت نرخ ۳ کد در دقیقه */
export async function createOtp(phone: string, purpose: OtpPurpose): Promise<OtpResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." };

  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase
    .from("otp_codes")
    .select("id", { count: "exact", head: true })
    .eq("phone", phone)
    .eq("purpose", purpose)
    .gte("created_at", oneMinuteAgo);
  if ((count ?? 0) >= RATE_LIMIT_PER_MINUTE) {
    return { ok: false, message: "تعداد درخواست کد زیاد است؛ یک دقیقه دیگر تلاش کنید." };
  }

  const code = String(randomInt(100000, 1000000)); // ۶ رقم با مولد تصادفی امن
  const { error } = await supabase.from("otp_codes").insert({
    phone,
    code,
    purpose,
    expires_at: new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString()
  });
  if (error) return { ok: false, message: "ثبت کد ناموفق بود؛ دوباره تلاش کنید." };
  return { ok: true, message: code };
}

/** بررسی کد: مصرف‌نشده، منقضی‌نشده، کمتر از سقف تلاش */
export async function verifyOtp(
  phone: string,
  purpose: OtpPurpose,
  code: string
): Promise<OtpResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." };

  const { data, error } = await supabase
    .from("otp_codes")
    .select("id, code, attempts, max_attempts, expires_at, used_at")
    .eq("phone", phone)
    .eq("purpose", purpose)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return { ok: false, message: "کدی برای این شماره پیدا نشد؛ کد جدید بگیرید." };
  if (new Date(data.expires_at).getTime() < Date.now()) {
    return { ok: false, message: "کد منقضی شده است؛ کد جدید بگیرید." };
  }
  if (data.attempts >= data.max_attempts) {
    return { ok: false, message: "تعداد تلاش‌های ناموفق زیاد بود؛ کد جدید بگیرید." };
  }
  if (data.code !== String(code).trim()) {
    await supabase
      .from("otp_codes")
      .update({ attempts: data.attempts + 1 })
      .eq("id", data.id);
    const left = data.max_attempts - (data.attempts + 1);
    return { ok: false, message: `کد نادرست است؛ ${left > 0 ? `${left} تلاش باقی مانده.` : "کد جدید بگیرید."}` };
  }
  const { error: usedError } = await supabase
    .from("otp_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", data.id);
  if (usedError) return { ok: false, message: "ثبت کد ناموفق بود؛ دوباره تلاش کنید." };
  return { ok: true, message: "کد تأیید شد." };
}

export { OTP_TTL_SECONDS, MAX_ATTEMPTS };
