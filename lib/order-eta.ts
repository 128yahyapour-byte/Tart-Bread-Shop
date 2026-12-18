import { SCHEDULE_DAYS, tehranWeekdayId, type ScheduleSlotName } from "@/lib/schedule";
import { formatJalali } from "@/lib/jalali";

/**
 * زمان تقریبی آماده‌شدن سفارش روی صفحهٔ پیگیری.
 * فقط نمایشی است و از برنامهٔ پخت همان روز، بازهٔ انتخاب‌شدهٔ مشتری و وضعیت فعلی سفارش
 * روی سرور محاسبه می‌شود؛ هیچ پیامی برای آن فرستاده نمی‌شود و در پایگاه‌داده ذخیره نمی‌شود.
 */

export interface OrderEtaInput {
  status: string;
  delivery_method?: string | null;
  delivery_time_slot?: string | null;
  delivery_date?: string | null;
}

export interface OrderEta {
  state: "estimate" | "slot_only" | "ready" | "out_for_delivery" | "delivered";
  label: string;
  value: string;
  hint?: string;
  at?: string | null;
}

const ETA_LABEL = "زمان تقریبی آماده‌شدن";
const TEHRAN_OFFSET = "+03:30";

const faDigits = (value: string): string =>
  value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

const faTwo = (n: number): string => n.toLocaleString("fa-IR", { minimumIntegerDigits: 2, useGrouping: false });

function tehranParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? NaN);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

function tehranDateKey(date: Date): string {
  const { year, month, day } = tehranParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** ساعت و دقیقهٔ تهران به شکل «۱۱:۳۰» */
function tehranClock(date: Date): string {
  const { hour, minute } = tehranParts(date);
  return `${faTwo(hour)}:${faTwo(minute)}`;
}

function validDeliveryDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00${TEHRAN_OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function slotPeriod(slot: string | null | undefined): ScheduleSlotName | null {
  if (!slot) return null;
  const match = slot.trim().match(/^(صبح|ظهر|عصر)/);
  return match ? (match[1] as ScheduleSlotName) : null;
}

/**
 * پایان بازهٔ پخت را به دقیقه از نیمه‌شب برمی‌گرداند؛
 * اگر زمان بازه در برنامه جای‌خالی (یا متن تأییدنشده) باشد، null برمی‌گردد.
 */
function parseBakeEndMinutes(time: string | null | undefined): number | null {
  const raw = (time ?? "").trim();
  if (!raw || /تأیید|اعلام|جای‌خالی|نامشخص|به‌زودی|پیش‌نمایش|—|-{2,}/.test(raw)) return null;
  const normalized = faDigits(raw);
  const tokens = [...normalized.matchAll(/(\d{1,2})(?::(\d{2}))?/g)];
  if (!tokens.length) return null;
  const last = tokens[tokens.length - 1];
  const hours = Number(last[1]);
  const minutes = last[2] ? Number(last[2]) : 0;
  if (!Number.isInteger(hours) || hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function slotOnlyValue(slot: string | null | undefined, deliveryDate: Date | null): string {
  const slotText = slot?.trim() || "بازهٔ انتخاب‌شده";
  return deliveryDate ? `بازهٔ تحویل: ${slotText} · ${formatJalali(deliveryDate, true)}` : `بازهٔ تحویل: ${slotText}`;
}

export function computeOrderEta(order: OrderEtaInput, now = new Date()): OrderEta | null {
  switch (order.status) {
    case "ready":
      return { state: "ready", label: ETA_LABEL, value: "آماده شد", hint: order.delivery_method === "courier" ? "سفارش آمادهٔ ارسال با پیک است." : "سفارش برای دریافت حضوری از مجتمع آماده است." };
    case "out_for_delivery":
      return { state: "out_for_delivery", label: ETA_LABEL, value: "در حال ارسال", hint: "پیک سفارش را به نشانی شما می‌آورد." };
    case "delivered":
      return { state: "delivered", label: ETA_LABEL, value: "تحویل شد" };
    case "confirmed":
    case "baking":
      break;
    default:
      return null;
  }

  const date = validDeliveryDate(order.delivery_date);
  const period = slotPeriod(order.delivery_time_slot);
  const slotHint = order.delivery_method === "courier" ? "آمادهٔ ارسال با پیک" : "آمادهٔ دریافت حضوری";
  const day = date ? SCHEDULE_DAYS.find((item) => item.id === tehranWeekdayId(date)) : undefined;
  const scheduleSlot = day && period ? day.slots.find((item) => item.name === period) : undefined;
  const endMinutes = scheduleSlot && scheduleSlot.products.length > 0 ? parseBakeEndMinutes(scheduleSlot.time) : null;

  if (!date || !scheduleSlot || endMinutes === null) {
    return {
      state: "slot_only",
      label: ETA_LABEL,
      value: slotOnlyValue(order.delivery_time_slot, date),
      hint: "برنامهٔ پخت این بازه هنوز نهایی نشده؛ فقط بازهٔ انتخابی شما نمایش داده می‌شود."
    };
  }

  const dateKey = tehranDateKey(date);
  const hours = Math.floor(endMinutes / 60);
  const minutes = endMinutes % 60;
  const readyAt = new Date(`${dateKey}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00${TEHRAN_OFFSET}`);
  if (Number.isNaN(readyAt.getTime())) {
    return {
      state: "slot_only",
      label: ETA_LABEL,
      value: slotOnlyValue(order.delivery_time_slot, date),
      hint: "برنامهٔ پخت این بازه هنوز نهایی نشده؛ فقط بازهٔ انتخابی شما نمایش داده می‌شود."
    };
  }

  if (readyAt.getTime() <= now.getTime()) {
    return {
      state: "estimate",
      label: ETA_LABEL,
      value: "به‌زودی آماده می‌شود",
      hint: `بر اساس برنامهٔ پخت این روز؛ ${slotHint}.`,
      at: readyAt.toISOString()
    };
  }

  const todayKey = tehranDateKey(now);
  const tomorrowKey = tehranDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const readyKey = tehranDateKey(readyAt);
  const clock = tehranClock(readyAt);
  let when: string;
  if (readyKey === todayKey) when = `امروز حدود ساعت ${clock}`;
  else if (readyKey === tomorrowKey) when = `فردا حدود ساعت ${clock}`;
  else when = `${formatJalali(readyAt, true)} حدود ساعت ${clock}`;

  return {
    state: "estimate",
    label: ETA_LABEL,
    value: when,
    hint: `بر اساس برنامهٔ پخت این روز و بازهٔ انتخابی شما؛ ${slotHint}.`,
    at: readyAt.toISOString()
  };
}
