import { faNumber, formatToman } from "@/lib/money";

export const DISCOUNT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const DISCOUNT_PREFIX_MAX_LENGTH = 20;
export const DISCOUNT_RANDOM_MIN_LENGTH = 4;
export const DISCOUNT_RANDOM_MAX_LENGTH = 12;
export const DISCOUNT_BATCH_MAX_COUNT = 200;

export type DiscountCodeRecord = {
  id: string;
  code: string;
  title: string | null;
  description: string | null;
  type: string;
  value: number;
  max_discount_amount: number | null;
  min_order_amount: number | null;
  max_uses: number | null;
  max_uses_per_customer: number | null;
  used_count: number | null;
  applies_to: string | null;
  applies_to_ids: string[] | null;
  first_order_only: boolean | null;
  new_customers_only: boolean | null;
  vip_only: boolean | null;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean | null;
  campaign_name: string | null;
  created_at: string;
};

export type DiscountGroup = {
  key: string;
  name: string;
  isCampaign: boolean;
  codes: DiscountCodeRecord[];
  representative: DiscountCodeRecord;
  createdAt: string;
};

export type DiscountScheduleState = {
  key: "active" | "scheduled" | "expired" | "exhausted" | "inactive";
  label: string;
  countdown: string | null;
};

export function normalizeDiscountPrefix(value: unknown): string {
  return String(value ?? "").trim().toUpperCase();
}

export function isValidDiscountPrefix(value: string): boolean {
  return /^[A-Z0-9_-]{1,20}$/.test(value);
}

export function isGeneratedDiscountCode(code: string, prefix: string, randomLength: number): boolean {
  if (!code.startsWith(prefix)) return false;
  const rest = code.slice(prefix.length);
  if (rest.length !== randomLength) return false;
  return [...rest].every((char) => DISCOUNT_CODE_ALPHABET.includes(char));
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${faNumber(days)} روز و ${faNumber(hours)} ساعت`;
  if (hours > 0) return `${faNumber(hours)} ساعت و ${faNumber(minutes)} دقیقه`;
  if (minutes > 0) return `${faNumber(minutes)} دقیقه`;
  return `${faNumber(seconds)} ثانیه`;
}

/** خروجی حالت زمان‌بندی و شمارش معکوس کد بر اساس وقت تهران/لحظهٔ جاری */
export function discountScheduleState(
  discount: Pick<DiscountCodeRecord, "is_active" | "starts_at" | "expires_at" | "max_uses" | "used_count">,
  nowMs: number
): DiscountScheduleState {
  if (!discount.is_active) return { key: "inactive", label: "غیرفعال", countdown: null };

  const startsAt = discount.starts_at ? new Date(discount.starts_at).getTime() : null;
  const expiresAt = discount.expires_at ? new Date(discount.expires_at).getTime() : null;

  if (startsAt !== null && Number.isFinite(startsAt) && startsAt > nowMs) {
    return {
      key: "scheduled",
      label: "زمان‌بندی‌شده",
      countdown: `شروع تا ${formatDuration(startsAt - nowMs)}`
    };
  }
  if (expiresAt !== null && Number.isFinite(expiresAt) && expiresAt <= nowMs) {
    return { key: "expired", label: "منقضی", countdown: null };
  }
  if (
    discount.max_uses !== null &&
    discount.max_uses !== undefined &&
    Number(discount.used_count ?? 0) >= Number(discount.max_uses)
  ) {
    return { key: "exhausted", label: "تمام‌شده", countdown: null };
  }
  if (expiresAt !== null && Number.isFinite(expiresAt)) {
    return {
      key: "active",
      label: "فعال",
      countdown: `پایان تا ${formatDuration(expiresAt - nowMs)}`
    };
  }
  return { key: "active", label: "فعال", countdown: "بدون زمان پایان" };
}

export function discountValueLabel(type: string, value: number, maxDiscountAmount?: number | null): string {
  if (type === "percent") {
    const base = `${faNumber(Number(value) || 0)}٪`;
    return maxDiscountAmount ? `${base} تا سقف ${formatToman(maxDiscountAmount)}` : base;
  }
  return formatToman(Number(value) || 0);
}

/** مقدار datetime-local به وقت تهران از یک ISO؛ برای فرم زمان‌بندی */
export function tehranDateTimeInputValue(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

/** تبدیل datetime-local تهران (YYYY-MM-DDTHH:mm) به ISO برای ذخیره */
export function tehranDateTimeToISO(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) return null;
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const date = new Date(`${withSeconds}+03:30`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** گروه‌بندی کدها: هر کمپین یک گروه و هر کد بی‌کمپین یک گروه جدا */
export function groupDiscountCodes(codes: DiscountCodeRecord[]): DiscountGroup[] {
  const groups = new Map<string, DiscountCodeRecord[]>();
  for (const code of codes) {
    const campaign = (code.campaign_name ?? "").trim();
    const key = campaign ? `campaign:${campaign}` : `code:${code.id}`;
    const list = groups.get(key) ?? [];
    list.push(code);
    groups.set(key, list);
  }

  return [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => a.code.localeCompare(b.code));
      const campaign = (sorted[0]?.campaign_name ?? "").trim();
      const createdAt = sorted.reduce(
        (latest, code) =>
          new Date(code.created_at).getTime() > new Date(latest).getTime() ? code.created_at : latest,
        sorted[0]?.created_at ?? new Date(0).toISOString()
      );
      return {
        key,
        name: campaign || sorted[0]?.code || "کد تخفیف",
        isCampaign: Boolean(campaign),
        codes: sorted,
        representative: sorted[0],
        createdAt
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
