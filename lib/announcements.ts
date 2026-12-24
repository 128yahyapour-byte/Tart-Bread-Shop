import type { DbClient } from "@/lib/db-client";
import { tehranToday } from "@/lib/admin/tehran";

/**
 * نوار اطلاعیهٔ فروشگاه — متن کوتاه، نوع، بازهٔ نمایش و پیوند اختیاری داخلی.
 * داده در تنظیم `announcement` با شکل `{ items: [...] }` نگه داشته می‌شود؛
 * تاریخ‌ها میلادی «YYYY-MM-DD» ذخیره می‌شوند و در پنل با تقویم جلالی انتخاب
 * می‌شوند. هر اطلاعیه فقط در بازهٔ خودش دیده می‌شود و اگر چند اطلاعیه هم‌زمان
 * فعال باشند، تازه‌ترین (آخرین مورد فهرست) نمایش داده می‌شود.
 */
export type AnnouncementType = "info" | "warning";

export interface AnnouncementItem {
  id: string;
  text: string;
  type: AnnouncementType;
  startsOn: string;
  endsOn: string;
  link: string;
}

export const ANNOUNCEMENT_TEXT_MAX = 140;
export const ANNOUNCEMENT_MAX_ITEMS = 10;
export const ANNOUNCEMENT_LINK_MAX = 200;

const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const ANNOUNCEMENT_TYPE_LABELS: Record<AnnouncementType, string> = {
  info: "اطلاع",
  warning: "هشدار"
};

function isDateString(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

function normalizeType(value: unknown): AnnouncementType {
  return value === "warning" ? "warning" : "info";
}

function normalizeItem(raw: unknown, index: number): AnnouncementItem | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const text = typeof source.text === "string" ? source.text.trim() : "";
  if (!text || text.length > ANNOUNCEMENT_TEXT_MAX) return null;
  const startsOn = typeof source.startsOn === "string" ? source.startsOn.trim() : "";
  const endsOn = typeof source.endsOn === "string" ? source.endsOn.trim() : "";
  if (!isDateString(startsOn) || !isDateString(endsOn) || endsOn < startsOn) return null;
  const link = typeof source.link === "string" ? source.link.trim() : "";
  const id = typeof source.id === "string" && ID_PATTERN.test(source.id) ? source.id : `announcement-${index}`;
  return {
    id,
    text,
    type: normalizeType(source.type),
    startsOn,
    endsOn,
    link: isInternalLink(link) ? link : ""
  };
}

/** پیوند باید داخلی و امن باشد: با «/» شروع شود و به API یا پنل نرود */
export function isInternalLink(value: string): boolean {
  if (!value) return false;
  if (value.length > ANNOUNCEMENT_LINK_MAX) return false;
  if (/\s/.test(value)) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  const path = value.toLowerCase();
  return !path.startsWith("/api") && !path.startsWith("/admin");
}

/** خواندن مقدار تنظیم (آرایه، شیء {items} یا یک اطلاعیهٔ تکی) به فهرست معتبر */
export function parseAnnouncementItems(value: unknown): AnnouncementItem[] {
  let raw: unknown = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === "object") {
    const candidate = (raw as Record<string, unknown>).items;
    if (Array.isArray(candidate)) list = candidate;
    else if ((raw as Record<string, unknown>).text) list = [raw];
  }
  return list
    .slice(0, ANNOUNCEMENT_MAX_ITEMS)
    .map((item, index) => normalizeItem(item, index))
    .filter((item): item is AnnouncementItem => Boolean(item));
}

export function isAnnouncementActive(item: AnnouncementItem, today: string): boolean {
  return item.startsOn <= today && item.endsOn >= today;
}

/**
 * اطلاعیهٔ قابل نمایش: از میان موارد فعال، تازه‌ترین — یعنی آخری در فهرست،
 * چون هر اطلاعیهٔ تازه یا ویرایش‌شده به پایان فهرست منتقل می‌شود.
 */
export function pickActiveAnnouncement(items: AnnouncementItem[], today: string): AnnouncementItem | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (isAnnouncementActive(items[index], today)) return items[index];
  }
  return null;
}

export type AnnouncementValidation =
  | { ok: true; items: AnnouncementItem[] }
  | { ok: false; message: string };

/** اعتبارسنجی کامل سمت سرور برای ذخیرهٔ فهرست اطلاعیه‌ها */
export function validateAnnouncementItems(input: unknown): AnnouncementValidation {
  if (!Array.isArray(input)) return { ok: false, message: "فهرست اطلاعیه‌ها معتبر نیست." };
  if (input.length > ANNOUNCEMENT_MAX_ITEMS) {
    return { ok: false, message: `حداکثر ${ANNOUNCEMENT_MAX_ITEMS} اطلاعیه می‌توانید بسازید.` };
  }

  const items: AnnouncementItem[] = [];
  const seenIds = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return { ok: false, message: "یکی از اطلاعیه‌ها معتبر نیست." };
    const source = raw as Record<string, unknown>;

    const text = typeof source.text === "string" ? source.text.trim() : "";
    if (!text) return { ok: false, message: "متن اطلاعیه را بنویسید." };
    if (text.length > ANNOUNCEMENT_TEXT_MAX) {
      return { ok: false, message: `متن اطلاعیه حداکثر ${ANNOUNCEMENT_TEXT_MAX} نویسه است.` };
    }

    if (source.type !== "info" && source.type !== "warning") {
      return { ok: false, message: "نوع اطلاعیه باید «اطلاع» یا «هشدار» باشد." };
    }

    const startsOn = typeof source.startsOn === "string" ? source.startsOn.trim() : "";
    const endsOn = typeof source.endsOn === "string" ? source.endsOn.trim() : "";
    if (!isDateString(startsOn) || !isDateString(endsOn)) {
      return { ok: false, message: "تاریخ شروع و پایان نمایش را انتخاب کنید." };
    }
    if (endsOn < startsOn) {
      return { ok: false, message: "تاریخ پایان نمی‌تواند پیش از تاریخ شروع باشد." };
    }

    const linkRaw = typeof source.link === "string" ? source.link.trim() : "";
    if (linkRaw && !isInternalLink(linkRaw)) {
      return { ok: false, message: "پیوند اطلاعیه باید نشانی داخلی سایت باشد؛ مثلاً /schedule" };
    }

    const id = typeof source.id === "string" && ID_PATTERN.test(source.id) ? source.id : "";
    if (!id) return { ok: false, message: "شناسهٔ یکی از اطلاعیه‌ها معتبر نیست." };
    if (seenIds.has(id)) return { ok: false, message: "شناسهٔ تکراری در فهرست اطلاعیه‌ها هست." };
    seenIds.add(id);

    items.push({ id, text, type: source.type, startsOn, endsOn, link: linkRaw });
  }

  return { ok: true, items };
}

/** فهرست اطلاعیه‌های ذخیره‌شده در تنظیمات */
export async function loadAnnouncementItems(supabase: DbClient): Promise<AnnouncementItem[]> {
  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "announcement")
    .maybeSingle();
  if (error) throw new Error("خواندن اطلاعیه‌های فروشگاه انجام نشد.");
  return parseAnnouncementItems(data?.value ?? null);
}

/** اطلاعیهٔ اکنون برای نوار فروشگاه؛ اگر چیزی فعال نیست null */
export async function loadActiveAnnouncement(
  supabase: DbClient,
  today = tehranToday()
): Promise<AnnouncementItem | null> {
  const items = await loadAnnouncementItems(supabase);
  return pickActiveAnnouncement(items, today);
}
