import { tehranWeekdayId } from "@/lib/schedule";

export const COURIER_WEEKDAYS = [
  { index: 0, label: "شنبه" },
  { index: 1, label: "یکشنبه" },
  { index: 2, label: "دوشنبه" },
  { index: 3, label: "سه‌شنبه" },
  { index: 4, label: "چهارشنبه" },
  { index: 5, label: "پنجشنبه" },
  { index: 6, label: "جمعه" }
] as const;

const WEEKDAY_INDEX: Record<string, number> = {
  shanbe: 0,
  yekshanbe: 1,
  doshanbe: 2,
  seshanbe: 3,
  chaharshanbe: 4,
  panjshanbe: 5,
  jome: 6
};

export interface CourierShiftRow {
  is_active?: boolean | null;
  work_days?: unknown;
  shift_start?: string | null;
  shift_end?: string | null;
  zone_ids?: unknown;
  max_concurrent?: number | null;
}

export interface CourierAvailability {
  onShift: boolean;
  inZone: boolean;
  underCapacity: boolean;
  eligible: boolean;
  statusLabel: string;
  reason: string | null;
}

export function parseWorkDays(value: unknown): number[] | null {
  if (value === null || value === undefined) return null;
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  const days = [...new Set(parsed.map((item) => Number(item)).filter((item) => Number.isInteger(item) && item >= 0 && item <= 6))];
  return days.length ? days.sort((a, b) => a - b) : null;
}

export function parseZoneIds(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function shiftMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function tehranClock(now = new Date()): { weekday: number; minutes: number; timeLabel: string } {
  const weekdayId = tehranWeekdayId(now);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = Number(values.hour) % 24;
  const minute = Number(values.minute) || 0;
  return {
    weekday: WEEKDAY_INDEX[weekdayId] ?? 0,
    minutes: hour * 60 + minute,
    timeLabel: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
  };
}

export function evaluateCourierAvailability(
  courier: CourierShiftRow,
  options: { zoneId?: string | null; activeLoad?: number; now?: Date } = {}
): CourierAvailability {
  if (courier.is_active === false) {
    return { onShift: false, inZone: false, underCapacity: false, eligible: false, statusLabel: "غیرفعال", reason: "این پیک غیرفعال است." };
  }
  const clock = tehranClock(options.now);
  const workDays = parseWorkDays(courier.work_days);
  const dayAllowed = !workDays || workDays.includes(clock.weekday);
  const start = shiftMinutes(courier.shift_start);
  const end = shiftMinutes(courier.shift_end);
  let timeAllowed = true;
  if (start !== null && end !== null) {
    timeAllowed = start <= end
      ? clock.minutes >= start && clock.minutes < end
      : clock.minutes >= start || clock.minutes < end;
  }
  const onShift = dayAllowed && timeAllowed;

  const zoneIds = parseZoneIds(courier.zone_ids);
  const zoneKnown = options.zoneId !== undefined;
  const inZone = zoneIds.length === 0 || !zoneKnown || Boolean(options.zoneId && zoneIds.includes(options.zoneId));

  const maxConcurrent = Math.max(1, Number(courier.max_concurrent) || 3);
  const activeLoad = Math.max(0, Number(options.activeLoad ?? 0));
  const underCapacity = activeLoad < maxConcurrent;

  let statusLabel = "آمادهٔ ارسال";
  let reason: string | null = null;
  if (!onShift) {
    statusLabel = "خارج از شیفت";
    reason = "پیک خارج از شیفت کاری است.";
  } else if (!inZone) {
    statusLabel = "خارج از محدوده";
    reason = "محدودهٔ تحویل این سفارش در محدودهٔ پیک نیست.";
  } else if (!underCapacity) {
    statusLabel = "پرظرفیت";
    reason = `سقف سفارش‌های همزمان این پیک (${maxConcurrent}) پر است.`;
  }

  return { onShift, inZone, underCapacity, eligible: onShift && inZone && underCapacity, statusLabel, reason };
}

/** خلاصهٔ روزهای کاری برای نمایش روی کارت پیک */
export function workDaysLabel(value: unknown): string {
  const days = parseWorkDays(value);
  if (!days) return "همهٔ روزها";
  return days.map((day) => COURIER_WEEKDAYS.find((item) => item.index === day)?.label ?? "").filter(Boolean).join("، ");
}

export function shiftLabel(start: unknown, end: unknown): string {
  const from = typeof start === "string" ? start.slice(0, 5) : "";
  const to = typeof end === "string" ? end.slice(0, 5) : "";
  if (!from || !to) return "تمام روز";
  return `${from} تا ${to}`;
}
