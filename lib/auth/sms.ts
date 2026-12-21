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

/* ─── پیکربندی پیامک: متغیرهای محیطی، در غیر این‌صورت کلیدهای ذخیره‌شده در پنل ─── */

export const SMS_SETTINGS_KEY = "sms";
/** هزینهٔ هر پیامک به واحد اعتبار پنل؛ مدیر می‌تواند در پنل تغییرش دهد */
export const DEFAULT_COST_PER_SMS = 1;
/** آستانهٔ هشدار اعتبار: کمتر از این تعداد پیامک به مدیر اطلاع داده می‌شود */
export const SMS_CREDIT_THRESHOLD = 1000;

export interface SmsPanelSettings {
  username: string;
  password: string;
  sender: string;
  costPerSms: number;
}

export interface SmsConfig {
  username: string;
  password: string;
  sender: string;
  source: "env" | "panel" | "none";
}

/** خواندن کلیدهای فراپیامک ذخیره‌شده در تنظیمات پنل (جدول settings، کلید «sms») */
export async function getSmsPanelSettings(): Promise<SmsPanelSettings> {
  const empty: SmsPanelSettings = { username: "", password: "", sender: "", costPerSms: DEFAULT_COST_PER_SMS };
  const supabase = getSupabaseAdmin();
  if (!supabase) return empty;
  try {
    const { data } = await supabase.from("settings").select("value").eq("key", SMS_SETTINGS_KEY).maybeSingle();
    const value = (data?.value ?? {}) as Partial<SmsPanelSettings>;
    return {
      username: String(value.username ?? ""),
      password: String(value.password ?? ""),
      sender: String(value.sender ?? ""),
      costPerSms: Number(value.costPerSms) > 0 ? Number(value.costPerSms) : DEFAULT_COST_PER_SMS
    };
  } catch {
    return empty;
  }
}

/** پیکربندی فعال پیامک: اول متغیرهای محیطی، بعد کلیدهای پنل مدیریت */
export async function getSmsConfig(): Promise<SmsConfig> {
  if (env.farapayamakUsername && env.farapayamakPassword && env.farapayamakSender) {
    return { username: env.farapayamakUsername, password: env.farapayamakPassword, sender: env.farapayamakSender, source: "env" };
  }
  const panel = await getSmsPanelSettings();
  if (panel.username && panel.password && panel.sender) {
    return { username: panel.username, password: panel.password, sender: panel.sender, source: "panel" };
  }
  return {
    username: env.farapayamakUsername || panel.username,
    password: env.farapayamakPassword || panel.password,
    sender: env.farapayamakSender || panel.sender,
    source: "none"
  };
}

/** آیا زیرساخت پیامک برای ارسال واقعاً آماده است؟ (محیطی یا پنل) */
export async function isSmsReady(): Promise<boolean> {
  const config = await getSmsConfig();
  return Boolean(config.username && config.password && config.sender);
}

/**
 * تا زمانی که پنل پیامکی متصل نیست، کد ورود/بازیابی برای تست در پاسخ برمی‌گردد
 * (حالت تست پروژه)؛ با تنظیم FARAPAYAMAK_* یا کلیدهای پنل دیگر کد نمایش داده نمی‌شود.
 * ALLOW_DEV_OTP=1 هم نمایش کد را در هر حالت مجاز می‌کند.
 */
export async function allowDevOtp(): Promise<boolean> {
  return !(await isSmsReady()) || process.env.ALLOW_DEV_OTP === "1";
}

/* خط برند و متن لغو در پایین هر پیامک (قاعدهٔ پیام‌های انبوه) */
export const SMS_BRAND_LINE = "نان تارت";
export const SMS_CANCEL_TEXT = "لغو11";

/** پیام کوتاه + پایین‌نویس ثابت «نان تارت / لغو11»؛ اگر پیام قبلاً پایین‌نویس داشت، دست‌نخورده می‌ماند */
export function withSmsFooter(message: string): string {
  const trimmed = message.replace(/\s+$/, "");
  if (trimmed.endsWith(SMS_CANCEL_TEXT)) return trimmed;
  return `${trimmed}\n${SMS_BRAND_LINE}\n${SMS_CANCEL_TEXT}`;
}

/**
 * ارسال پیامک از طریق زیرساخت فراپیامک (پنل payamak-panel):
 * POST https://rest.payamak-panel.com/api/SendSMS/SendSMS با نام کاربری و
 * رمز پنل و شمارهٔ خط فرستنده. متن هر پیامک کوتاه است و پایین‌نویس ثابت
 * «نان تارت / لغو11» خودکار اضافه می‌شود. اگر پیکربندی ناقص باشد، تلاش در
 * sms_log با وضعیت skipped ثبت می‌شود و ارسال در محیط توسعه (با متغیر
 * ALLOW_DEV_OTP=1) کد را در پاسخ برمی‌گرداند — هرگز در محیط واقعی.
 */
export async function sendSms(
  phone: string,
  message: string,
  template: "otp" | "order_status" | "manual" | "subscription" | "waitlist" | "review_reminder" | "wholesale_reminder" | "b2b_weekly" = "otp"
): Promise<{ sent: boolean; providerRef?: string }> {
  const supabase = getSupabaseAdmin();
  const loggedMessage = withSmsFooter(template === "otp" ? message.replace(/\d{6}/g, "••••••") : message);
  const config = await getSmsConfig();
  if (!(config.username && config.password && config.sender)) {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "skipped", provider: "none" });
    return { sent: false };
  }
  try {
    const response = await fetch("https://rest.payamak-panel.com/api/SendSMS/SendSMS", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        username: config.username,
        password: config.password,
        to: phone,
        from: config.sender,
        text: withSmsFooter(message),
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

/* ─── استعلام اعتبار و اتصال پنل فراپیامک ─────────────────────────────────── */

export interface SmsCredit {
  ok: boolean;
  credit: number | null;
  retStatus: number | null;
  message: string;
}

/** پیام فارسی کدهای رایج RetStatus فراپیامک */
export function retStatusMessage(retStatus: number | null): string {
  switch (retStatus) {
    case 1: return "موفق";
    case 11: return "نام کاربری یا رمز پنل فراپیامک اشتباه است.";
    case 20: return "اعتبار پنل کافی نیست.";
    case 35: return "اطلاعات ارسالی به فراپیامک نامعتبر است.";
    case 0: return "پاسخ نامشخص از فراپیامک.";
    default: return `اتصال به فراپیامک برقرار نشد (کد ${retStatus ?? "—"}).`;
  }
}

/** ماندهٔ اعتبار پنل فراپیامک (POST /api/SendSMS/GetCredit) */
export async function getSmsCredit(config: SmsConfig): Promise<SmsCredit> {
  if (!config.username || !config.password) {
    return { ok: false, credit: null, retStatus: null, message: "نام کاربری یا رمز فراپیامک تنظیم نشده است." };
  }
  try {
    const response = await fetch("https://rest.payamak-panel.com/api/SendSMS/GetCredit", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: config.username, password: config.password }),
      signal: AbortSignal.timeout(15000)
    });
    const json = (await response.json().catch(() => null)) as {
      RetStatus?: number | string;
      Value?: string | number;
    } | null;
    const retStatus = Number(json?.RetStatus ?? 0);
    if (!response.ok || retStatus !== 1) {
      return { ok: false, credit: null, retStatus, message: retStatusMessage(retStatus) };
    }
    const credit = Number.parseFloat(String(json?.Value ?? ""));
    if (!Number.isFinite(credit)) {
      return { ok: false, credit: null, retStatus, message: "اعتبار پنل خوانده نشد." };
    }
    return { ok: true, credit, retStatus, message: "اتصال برقرار است." };
  } catch {
    return { ok: false, credit: null, retStatus: null, message: "ارتباط با فراپیامک برقرار نشد؛ کمی بعد دوباره تلاش کنید." };
  }
}

/* ─── استعلام تحویل پیامک (رسیدن به گوشی) ───────────────────────────────────── */

export interface SmsDelivery {
  /** وضعیت پایدار برای ذخیره در sms_log */
  status: "phone" | "operator" | "provider" | "failed" | "pending" | "unknown";
  label: string;
  code: number | null;
}

const DELIVERY_LABELS: Record<string, string> = {
  phone: "رسیده به گوشی",
  operator: "رسیده به مخابرات",
  provider: "رسیده به سرویس‌دهنده",
  failed: "ناموفق",
  pending: "در انتظار تحویل",
  unknown: "وضعیت نامشخص"
};

/**
 * استعلام وضعیت تحویل یک پیامک ارسال‌شده با شناسهٔ رهگیری فراپیامک
 * (POST /api/SendSMS/GetDeliveries). کد -۱ و ۰ یعنی هنوز در جریان است؛
 * ۱ رسیده به گوشی، ۲ رسیده به مخابرات، ۸ رسیده به سرویس‌دهنده، ۱۶ ناموفق.
 */
export async function getSmsDeliveryStatus(providerRef: string): Promise<SmsDelivery> {
  const unknown: SmsDelivery = { status: "unknown", label: DELIVERY_LABELS.unknown, code: null };
  const ref = String(providerRef ?? "").trim();
  if (!ref) return unknown;
  const config = await getSmsConfig();
  if (!config.username || !config.password) return unknown;
  try {
    const response = await fetch("https://rest.payamak-panel.com/api/SendSMS/GetDeliveries", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        username: config.username,
        password: config.password,
        recId: ref
      }),
      signal: AbortSignal.timeout(15000)
    });
    const json = (await response.json().catch(() => null)) as {
      RetStatus?: number | string;
      Value?: string | number;
    } | null;
    if (!response.ok || Number(json?.RetStatus ?? 0) !== 1) return unknown;
    const code = Number(json?.Value ?? NaN);
    if (!Number.isFinite(code)) return unknown;
    if (code === 1) return { status: "phone", label: DELIVERY_LABELS.phone, code };
    if (code === 2) return { status: "operator", label: DELIVERY_LABELS.operator, code };
    if (code === 8) return { status: "provider", label: DELIVERY_LABELS.provider, code };
    if (code === 16) return { status: "failed", label: DELIVERY_LABELS.failed, code };
    return { status: "pending", label: DELIVERY_LABELS.pending, code };
  } catch {
    return unknown;
  }
}
