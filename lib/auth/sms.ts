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
  template: "otp" | "order_status" | "manual" | "subscription" | "waitlist" | "review_reminder" | "wholesale_reminder" | "b2b_weekly" | "courier" = "otp",
  options?: { ignoreOptOut?: boolean }
): Promise<{ sent: boolean; providerRef?: string }> {
  const supabase = getSupabaseAdmin();
  const loggedMessage = withSmsFooter(template === "otp" ? message.replace(/\d{6}/g, "••••••") : message);
  const config = await getSmsConfig();
  if (!(config.username && config.password && config.sender)) {
    await logSms(supabase, { phone, message: loggedMessage, template, status: "skipped", provider: "none" });
    return { sent: false };
  }
  if (!options?.ignoreOptOut && (await isPhoneOptedOut(phone))) {
    /* شماره با ارسال «۱۱» انصراف داده؛ هیچ پیامکی برایش فرستاده نمی‌شود */
    await logSms(supabase, { phone, message: loggedMessage, template, status: "skipped", provider: "optout" });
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
export async function getSmsDeliveryStatus(providerRef: string, providedConfig?: SmsConfig): Promise<SmsDelivery> {
  const unknown: SmsDelivery = { status: "unknown", label: DELIVERY_LABELS.unknown, code: null };
  const ref = String(providerRef ?? "").trim();
  if (!ref) return unknown;
  const config = providedConfig ?? (await getSmsConfig());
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

/* ─── استعلام خودکار ساعتی تحویل پیامک‌ها ───────────────────────────────────── */

export interface SmsDeliverySyncResult {
  ok: boolean;
  checked: number;
  changed: number;
  updated: number;
  finished: number;
  message: string;
}

const SMS_DELIVERY_SYNC_LIMIT = 50;
const SMS_DELIVERY_SYNC_CONCURRENCY = 5;

/**
 * هر بار که زمان‌بند ساعتی این تابع را صدا می‌زند، پیامک‌های ارسال‌شده‌ای را که
 * وضعیت تحویلشان هنوز نهایی نشده (یا هنوز استعلام نشده) با GetDeliveries
 * فراپیامک بررسی می‌کند و نتیجه را در sms_log می‌نویسد. ردیف‌هایی که به گوشی
 * رسیده‌اند یا ناموفق شده‌اند دیگر تکرار نمی‌شوند.
 */
export async function syncSmsDeliveryStatuses(limit = SMS_DELIVERY_SYNC_LIMIT): Promise<SmsDeliverySyncResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, checked: 0, changed: 0, updated: 0, finished: 0, message: "پایگاه‌داده متصل نیست." };
  }
  const config = await getSmsConfig();
  if (!(config.username && config.password)) {
    return {
      ok: true,
      checked: 0,
      changed: 0,
      updated: 0,
      finished: 0,
      message: "پیکربندی فراپیامک کامل نیست؛ استعلام خودکار تحویل فعلاً انجام نمی‌شود."
    };
  }

  const { data, error } = await supabase
    .from("sms_log")
    .select("id, provider_ref, delivery_status")
    .eq("status", "sent")
    .neq("provider_ref", "")
    .or("delivery_status.is.null,delivery_status.eq.operator,delivery_status.eq.provider,delivery_status.eq.pending,delivery_status.eq.unknown")
    .order("delivery_checked_at", { ascending: true, nullsFirst: true })
    .limit(Math.max(1, Math.min(200, Math.floor(limit) || SMS_DELIVERY_SYNC_LIMIT)));
  if (error) {
    return { ok: false, checked: 0, changed: 0, updated: 0, finished: 0, message: "خواندن پیامک‌های در انتظار استعلام انجام نشد." };
  }

  const rows = ((data ?? []) as { id: string; provider_ref: string | null; delivery_status: string | null }[]).filter((row) =>
    String(row.provider_ref ?? "").trim()
  );
  let checked = 0;
  let changed = 0;
  let updated = 0;
  let finished = 0;

  for (let start = 0; start < rows.length; start += SMS_DELIVERY_SYNC_CONCURRENCY) {
    const chunk = rows.slice(start, start + SMS_DELIVERY_SYNC_CONCURRENCY);
    const results = await Promise.all(
      chunk.map(async (row) => ({
        row,
        delivery: await getSmsDeliveryStatus(String(row.provider_ref), config)
      }))
    );
    for (const { row, delivery } of results) {
      checked += 1;
      if (delivery.status === "phone" || delivery.status === "failed") finished += 1;
      const statusChanged = delivery.status !== row.delivery_status;
      const { error: updateError } = await supabase
        .from("sms_log")
        .update({
          delivery_code: delivery.code,
          delivery_status: delivery.status,
          delivery_checked_at: new Date().toISOString()
        })
        .eq("id", row.id);
      if (!updateError) {
        updated += 1;
        if (statusChanged) changed += 1;
      }
    }
  }

  return {
    ok: true,
    checked,
    changed,
    updated,
    finished,
    message: checked === 0
      ? "پیامکی در انتظار استعلام خودکار نیست."
      : `استعلام خودکار تحویل: ${checked} پیامک بررسی شد، ${changed} وضعیت تازه، ${finished} نهایی.`
  };
}

/* ─── پیامک‌های دریافتی و انصراف «۱۱» / فعال‌سازی مجدد «۱۲» ────────────────── */

export interface ReceivedSms {
  id: number;
  phone: string;
  body: string;
  receivedAt: string;
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** تبدیل ارقام فارسی/عربی به لاتین */
export function normalizeDigits(input: string): string {
  return String(input ?? "").replace(/[۰-۹٠-٩]/g, (character) => {
    const persian = PERSIAN_DIGITS.indexOf(character);
    if (persian >= 0) return String(persian);
    return String(ARABIC_DIGITS.indexOf(character));
  });
}

/** یکدست‌سازی شمارهٔ موبایل: ۹۸/۰۰۹۸/+۹۸ حذف و صفر ابتدای ۱۰ رقم اضافه می‌شود */
export function normalizeSmsPhone(input: string): string {
  let digits = normalizeDigits(input).replace(/\D/g, "");
  if (digits.startsWith("0098")) digits = digits.slice(4);
  else if (digits.startsWith("98") && digits.length >= 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("9")) digits = `0${digits}`;
  return digits;
}

/** دستور داخل متن پیامک دریافتی: «۱۱» یا «لغو11» انصراف، «۱۲» فعال‌سازی مجدد */
function classifySmsCommand(body: string): "optout" | "optin" | null {
  const text = normalizeDigits(body).replace(/\s+/g, "").replace(/^لغو/, "");
  if (text === "11") return "optout";
  if (text === "12") return "optin";
  return null;
}

/** آیا این شماره با ارسال «۱۱» انصراف داده و هنوز فعال‌سازی مجدد نکرده است؟ */
export async function isPhoneOptedOut(phone: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  try {
    const { data } = await supabase
      .from("sms_optouts")
      .select("id")
      .eq("phone", normalizeSmsPhone(phone))
      .eq("status", "optout")
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

/** خواندن صندوق دریافتی فراپیامک (POST /api/SendSMS/GetMessages) */
export async function getReceivedMessages(count = 100): Promise<ReceivedSms[]> {
  const config = await getSmsConfig();
  if (!config.username || !config.password) return [];
  try {
    const response = await fetch("https://rest.payamak-panel.com/api/SendSMS/GetMessages", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        username: config.username,
        password: config.password,
        location: "1",
        from: "",
        index: "0",
        count: String(count)
      }),
      signal: AbortSignal.timeout(20000)
    });
    const json = (await response.json().catch(() => null)) as {
      MyBase?: { RetStatus?: number | string };
      Data?: { MsgID?: number | string; Body?: string; SendDate?: string; Sender?: string }[] | null;
    } | null;
    if (!response.ok || Number(json?.MyBase?.RetStatus ?? 0) !== 1) return [];
    return (json?.Data ?? []).map((message) => {
      const rawDate = String(message.SendDate ?? "");
      const isoDate = /[Z+]|-\d{2}:/.test(rawDate) ? rawDate : `${rawDate}Z`;
      return {
        id: Number(message.MsgID ?? 0),
        phone: normalizeSmsPhone(String(message.Sender ?? "")),
        body: String(message.Body ?? ""),
        receivedAt: new Date(isoDate).toISOString()
      };
    }).filter((message) => Number.isFinite(message.id) && message.id > 0 && message.phone);
  } catch {
    return [];
  }
}

export interface SmsOptOutSyncResult {
  stored: number;
  optedOut: number;
  optedIn: number;
  message: string;
}

/** فقط پیام‌های سه روز اخیر پردازش می‌شوند تا انصراف‌های قدیمی دوباره فعال نشوند */
const SMS_INBOX_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * همگام‌سازی صندوق دریافتی: پیام‌های تازه در sms_inbox ذخیره می‌شوند؛ «۱۱»
 * شماره را در sms_optouts غیرفعال و پیامک راهنمای «۱۲» می‌فرستد، و «۱۲»
 * شماره را دوباره فعال می‌کند.
 */
export async function syncSmsOptOuts(): Promise<SmsOptOutSyncResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { stored: 0, optedOut: 0, optedIn: 0, message: "پایگاه‌داده متصل نیست." };
  const now = Date.now();
  const messages = (await getReceivedMessages(100)).filter(
    (message) => Number.isFinite(Date.parse(message.receivedAt)) && Date.parse(message.receivedAt) > now - SMS_INBOX_WINDOW_MS
  );
  if (messages.length === 0) {
    return { stored: 0, optedOut: 0, optedIn: 0, message: "پیام تازه‌ای در سه روز اخیر نیست." };
  }

  const { data: known } = await supabase.from("sms_inbox").select("id").in("id", messages.map((message) => message.id));
  const knownIds = new Set(((known ?? []) as { id: number | string }[]).map((row) => Number(row.id)));
  const fresh = messages.filter((message) => !knownIds.has(message.id));

  let stored = 0;
  let optedOut = 0;
  let optedIn = 0;
  for (const message of fresh) {
    const action = classifySmsCommand(message.body);
    try {
      await supabase.from("sms_inbox").insert({
        id: message.id,
        sender_phone: message.phone,
        body: message.body,
        action,
        received_at: message.receivedAt
      });
      stored += 1;
    } catch {
      continue;
    }
    if (!action) continue;

    const { data: current } = await supabase
      .from("sms_optouts")
      .select("status")
      .eq("phone", message.phone)
      .maybeSingle();
    const currentStatus = (current as { status?: string } | null)?.status ?? null;

    if (action === "optout" && currentStatus !== "optout") {
      try {
        await supabase
          .from("sms_optouts")
          .upsert({ phone: message.phone, status: "optout", updated_at: new Date().toISOString() });
        optedOut += 1;
        await sendSms(
          message.phone,
          "دریافت پیامک‌های نان تارت برای شما غیرفعال شد؛ برای فعال‌سازی مجدد عدد ۱۲ را به همین شماره ارسال کنید.",
          "manual",
          { ignoreOptOut: true }
        );
      } catch {
        /* خطای ثبت انصراف نباید بقیهٔ پیام‌ها را متوقف کند */
      }
    } else if (action === "optin" && currentStatus === "optout") {
      try {
        await supabase
          .from("sms_optouts")
          .upsert({ phone: message.phone, status: "optin", updated_at: new Date().toISOString() });
        optedIn += 1;
        await sendSms(message.phone, "دریافت پیامک‌های نان تارت دوباره فعال شد.", "manual");
      } catch {
        /* خطای فعال‌سازی نباید بقیهٔ پیام‌ها را متوقف کند */
      }
    }
  }

  return { stored, optedOut, optedIn, message: `پیام‌های تازه: ${stored}، انصراف: ${optedOut}، فعال‌سازی مجدد: ${optedIn}.` };
}
