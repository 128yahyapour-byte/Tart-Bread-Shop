"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { isJalaliLeap, jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";

/**
 * تقویم انتخاب‌تاریخ شمسی (جلالی) هماهنگ با تقویم ایران.
 * مقدار ورودی و خروجی همان رشتهٔ استاندارد میلادی YYYY-MM-DD است تا منطق سرور
 * دست‌نخورده بماند؛ همهٔ نمایش‌ها (ماه، روز، روزهای هفته با شروع از شنبه و ارقام)
 * به‌طور کامل شمسی و فارسی است. منطقهٔ زمانی مرجع: تهران.
 *
 * برای تقویم سفارش‌ها (با prop «showClosures»):
 * - «امروز» با حلقهٔ سرخ و برچسب «امروز» مشخص است و در بالای تقویم هم تاریخ امروز
 *   نوشته می‌شود.
 * - «روزهای تعطیلی نانوایی» (روزهایی که هر دو روش تحویل در همهٔ بازه‌ها بسته‌اند)
 *   از سرور خوانده و با خط‌خوردگی و برچسب «تعطیل» نشان داده می‌شوند و قابل انتخاب
 *   نیستند؛ روزهایی که فقط بخشی از بازه‌ها/روش‌ها بسته است نقطهٔ طلایی می‌گیرند.
 * - انتخاب روز آسان‌تر است: انتخاب مستقیم ماه و سال، میان‌بر «امروز» و «فردا»/«روز
 *   بعدی باز»، حرکت با کلیدهای جهت‌دار و PageUp/PageDown و دکمه‌های بزرگ‌تر لمسی.
 */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function fa(value: number): string {
  return value.toLocaleString("fa-IR", { useGrouping: false });
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** رشتهٔ میلادی YYYY-MM-DD → آبجکت Date (نیمروز UTC تا تاریخ در تهران جابه‌جا نشود) */
function toDate(value: string): Date {
  return new Date(`${value}T12:00:00Z`);
}

/** جلالی → رشتهٔ میلادی استاندارد */
function toGregorianString(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return `${gy}-${pad(gm)}-${pad(gd)}`;
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** افزودن روز به تاریخ میلادی (نیمروز UTC تا تاریخ در انتقال روز/ماه جابه‌جا نشود) */
function addDays(value: string, delta: number): string {
  const date = toDate(value);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** رشتهٔ میلادی → رشتهٔ جلالی برای نمایش: ۱۴۰۳/۰۸/۱۵ */
export function jalaliDisplay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "—";
  const { jy, jm, jd } = toJalali(toDate(value));
  return `${fa(jy)}/${fa(jm).padStart(2, FA_DIGITS[0])}/${fa(jd).padStart(2, FA_DIGITS[0])}`;
}

/** رشتهٔ میلادی → «۱۵ آبان ۱۴۰۳» */
export function jalaliDisplayLong(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "—";
  const { jy, jm, jd } = toJalali(toDate(value));
  return `${fa(jd)} ${jalaliMonths[jm - 1]} ${fa(jy)}`;
}

/** امروز تهران به شکل رشتهٔ میلادی استاندارد */
export function tehranTodayString(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
}

const WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

function monthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

/** ستون شمسی روز (شنبه = ۰) */
function weekdayColumn(value: string): number {
  const date = toDate(value);
  const gregorianWeekday = date.getUTCDay(); // یکشنبه = ۰ … شنبه = ۶
  return (gregorianWeekday + 1) % 7;
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  /** نمایش روزهای تعطیلی نانوایی از سرور و غیرفعال‌کردن آن‌ها در تقویم سفارش */
  showClosures?: boolean;
  /** روزهای تعطیل شناخته‌شده از بیرون (میلادی YYYY-MM-DD) */
  unavailableDates?: string[];
};

export default function JalaliDatePicker({
  value,
  onChange,
  min,
  max,
  clearable = false,
  placeholder = "انتخاب تاریخ…",
  className = "",
  style,
  ariaLabel = "انتخاب تاریخ",
  showClosures = false,
  unavailableDates
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const today = tehranTodayString();
  const valid = isDateString(value);
  const view = useMemo(() => {
    if (valid) return toJalali(toDate(value));
    if (isDateString(min)) return toJalali(toDate(min));
    return toJalali(toDate(today));
  }, [min, today, valid, value]);
  const [viewYear, setViewYear] = useState(view.jy);
  const [viewMonth, setViewMonth] = useState(view.jm);
  const [focusedDate, setFocusedDate] = useState(() => {
    if (valid) return value;
    if (isDateString(min) && min > today) return min;
    return today;
  });

  /* روزهای تعطیل نانوایی: از سرور برای ماهِ در حال نمایش، با کش هر ماه */
  const [closedFetched, setClosedFetched] = useState<string[]>([]);
  const [partialDates, setPartialDates] = useState<string[]>([]);
  const [closureState, setClosureState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const closureCache = useRef(new Map<string, { closed: string[]; partial: string[] }>());

  const closedSet = useMemo(() => {
    const dates = unavailableDates ?? [];
    return new Set<string>([...dates, ...(showClosures ? closedFetched : [])]);
  }, [closedFetched, showClosures, unavailableDates]);
  const partialSet = useMemo(
    () => new Set<string>(showClosures ? partialDates : []),
    [partialDates, showClosures]
  );

  /* وقتی مقدار از بیرون تغییر می‌کند، نمای تقویم هم هم‌راستا شود */
  useEffect(() => {
    setViewYear(view.jy);
    setViewMonth(view.jm);
  }, [view.jm, view.jy]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function isOutOfRange(gregorian: string): boolean {
    if (isDateString(min) && gregorian < min) return true;
    if (isDateString(max) && gregorian > max) return true;
    return false;
  }

  const minMonth = isDateString(min) ? toJalali(toDate(min)) : null;
  const maxMonth = isDateString(max) ? toJalali(toDate(max)) : null;
  const atMinMonth = Boolean(
    minMonth && (viewYear < minMonth.jy || (viewYear === minMonth.jy && viewMonth <= minMonth.jm))
  );
  const atMaxMonth = Boolean(
    maxMonth && (viewYear > maxMonth.jy || (viewYear === maxMonth.jy && viewMonth >= maxMonth.jm))
  );

  const todayJalali = toJalali(toDate(today));
  const minYearOption = minMonth ? minMonth.jy : Math.min(todayJalali.jy - 1, viewYear);
  const maxYearOption = maxMonth ? maxMonth.jy : Math.max(todayJalali.jy + 2, viewYear);
  const yearOptions: number[] = [];
  for (let year = Math.min(minYearOption, viewYear); year <= Math.max(maxYearOption, viewYear); year += 1) {
    yearOptions.push(year);
  }

  const days = useMemo(() => {
    const first = toGregorianString(viewYear, viewMonth, 1);
    const leading = weekdayColumn(first);
    const length = monthLength(viewYear, viewMonth);
    const cells: { day: number; gregorian: string }[] = [];
    for (let day = 1; day <= length; day += 1) {
      cells.push({ day, gregorian: toGregorianString(viewYear, viewMonth, day) });
    }
    return { leading, cells };
  }, [viewMonth, viewYear]);

  /* خواندن روزهای تعطیل نانوایی برای ماهِ در حال نمایش (فقط وقتی تقویم باز است) */
  useEffect(() => {
    if (!open || !showClosures || !days.cells.length) return;
    const key = `${viewYear}-${viewMonth}`;
    const cached = closureCache.current.get(key);
    if (cached) {
      setClosedFetched(cached.closed);
      setPartialDates(cached.partial);
      setClosureState("done");
      return;
    }
    const controller = new AbortController();
    const from = days.cells[0].gregorian;
    const to = days.cells[days.cells.length - 1].gregorian;
    setClosureState("loading");
    fetch(`/api/delivery-closures?from=${from}&to=${to}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as {
          ok?: boolean;
          message?: string;
          closedDates?: unknown;
          partialDates?: unknown;
        };
        if (!response.ok || !result?.ok) {
          throw new Error(result?.message ?? "خواندن روزهای تعطیل انجام نشد.");
        }
        const closed = Array.isArray(result.closedDates) ? result.closedDates.filter(isDateString) : [];
        const partial = Array.isArray(result.partialDates) ? result.partialDates.filter(isDateString) : [];
        closureCache.current.set(key, { closed, partial });
        setClosedFetched(closed);
        setPartialDates(partial);
        setClosureState("done");
      })
      .catch(() => {
        if (!controller.signal.aborted) setClosureState("error");
      });
    return () => controller.abort();
  }, [days.cells, open, showClosures, viewMonth, viewYear]);

  /* فوکوس کیبورد روی روز جاری تقویم بماند */
  useEffect(() => {
    if (!open) return;
    const button = gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusedDate}"]`);
    if (button) button.focus();
  }, [focusedDate, open, viewMonth, viewYear]);

  function goToMonth(year: number, month: number) {
    const first = toGregorianString(year, month, 1);
    const last = toGregorianString(year, month, monthLength(year, month));
    let focus = first;
    if (isDateString(min) && focus < min) focus = min <= last ? min : first;
    if (isDateString(max) && focus > max) focus = max >= first ? max : first;
    if (isDateString(min) && focus < min) focus = first;
    setViewYear(year);
    setViewMonth(month);
    setFocusedDate(focus);
  }

  function shiftMonth(delta: number) {
    let month = viewMonth + delta;
    let year = viewYear;
    if (month < 1) {
      month = 12;
      year -= 1;
    } else if (month > 12) {
      month = 1;
      year += 1;
    }
    goToMonth(year, month);
  }

  function openCalendar() {
    let focus = valid ? value : today;
    if (!valid && isDateString(min) && min > today) focus = min;
    if (isDateString(min) && focus < min) focus = min;
    if (isDateString(max) && focus > max) focus = max;
    const target = toJalali(toDate(focus));
    setViewYear(target.jy);
    setViewMonth(target.jm);
    setFocusedDate(focus);
    setOpen(true);
  }

  function moveFocus(deltaDays: number) {
    let next = addDays(/^\d{4}-\d{2}-\d{2}$/.test(focusedDate) ? focusedDate : today, deltaDays);
    if (isDateString(min) && next < min) next = min;
    if (isDateString(max) && next > max) next = max;
    const target = toJalali(toDate(next));
    setFocusedDate(next);
    if (target.jy !== viewYear || target.jm !== viewMonth) {
      setViewYear(target.jy);
      setViewMonth(target.jm);
    }
  }

  function onGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    /* چیدمان راست‌به‌چپ است: فلش راست روز قبل و فلش چپ روز بعد */
    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveFocus(-1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveFocus(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(-7);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFocus(7);
    } else if (event.key === "PageUp") {
      event.preventDefault();
      shiftMonth(-1);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      shiftMonth(1);
    }
  }

  function select(gregorian: string) {
    onChange(gregorian);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function selectIfOpen(gregorian: string) {
    if (isOutOfRange(gregorian) || closedSet.has(gregorian)) return;
    select(gregorian);
  }

  function nextOpenDate(): string | null {
    if (!showClosures) return null;
    const start = isDateString(min) && min > today ? min : today;
    for (let offset = 0; offset <= 14; offset += 1) {
      const candidate = addDays(start, offset);
      if (isDateString(max) && candidate > max) return null;
      if (isDateString(min) && candidate < min) continue;
      const closed = closedSet.has(candidate);
      /* امروز دکمهٔ جدا دارد؛ دکمهٔ «فردا» اولین روز بازِ پس از امروز را می‌دهد */
      if (candidate === today && !closed) continue;
      if (!closed) return candidate;
    }
    return null;
  }

  const nextOpen = nextOpenDate();
  const hasPartial = showClosures && days.cells.some(
    (cell) => partialSet.has(cell.gregorian) && !closedSet.has(cell.gregorian)
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (open) setOpen(false);
          else openCalendar();
        }}
        className={className || "rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"}
        style={style}
      >
        <span className={valid ? "font-nums" : "text-tart-muted"}>{valid ? jalaliDisplay(value) : placeholder}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
          className="mr-1.5 inline-block h-4 w-4 align-middle text-tart-muted"
        >
          <rect x="3" y="5" width="18" height="16" rx="2.5" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="تقویم شمسی"
          className="absolute right-0 z-50 mt-2 w-[min(21rem,calc(100vw_-_2rem))] rounded-2xl border border-tart-charcoal/10 bg-white p-3 shadow-[0_16px_48px_rgba(26,26,26,.18)]"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              disabled={atMinMonth}
              aria-label="ماه قبل"
              className="grid h-9 w-9 place-items-center rounded-xl text-base font-bold text-tart-charcoal transition hover:bg-tart-cream disabled:opacity-30"
            >
              ›
            </button>
            <div className="flex items-center gap-1">
              <select
                aria-label="ماه"
                value={viewMonth}
                onChange={(event) => goToMonth(viewYear, Number(event.target.value))}
                className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-xs font-extrabold text-tart-charcoal"
              >
                {jalaliMonths.map((name, index) => {
                  const month = index + 1;
                  const blockedBefore = Boolean(minMonth && viewYear === minMonth.jy && month < minMonth.jm);
                  const blockedAfter = Boolean(maxMonth && viewYear === maxMonth.jy && month > maxMonth.jm);
                  return (
                    <option key={name} value={month} disabled={blockedBefore || blockedAfter}>
                      {name}
                    </option>
                  );
                })}
              </select>
              <select
                aria-label="سال"
                value={viewYear}
                onChange={(event) => {
                  const nextYear = Number(event.target.value);
                  let nextMonth = viewMonth;
                  if (minMonth && nextYear === minMonth.jy && nextMonth < minMonth.jm) nextMonth = minMonth.jm;
                  if (maxMonth && nextYear === maxMonth.jy && nextMonth > maxMonth.jm) nextMonth = maxMonth.jm;
                  goToMonth(nextYear, nextMonth);
                }}
                className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-xs font-extrabold text-tart-charcoal"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {fa(year)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              disabled={atMaxMonth}
              aria-label="ماه بعد"
              className="grid h-9 w-9 place-items-center rounded-xl text-base font-bold text-tart-charcoal transition hover:bg-tart-cream disabled:opacity-30"
            >
              ‹
            </button>
          </div>

          <p className="mt-2 rounded-xl bg-tart-cream px-3 py-1.5 text-center text-[10px] font-bold text-tart-brown">
            امروز: {jalaliDisplayLong(today)}
          </p>

          <div
            className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-tart-muted"
            aria-hidden="true"
          >
            {WEEKDAYS.map((weekday, index) => (
              <span key={`${weekday}-${index}`}>{weekday}</span>
            ))}
          </div>

          <div
            ref={gridRef}
            role="group"
            aria-label="روزهای ماه"
            onKeyDown={onGridKeyDown}
            className="mt-1 grid grid-cols-7 gap-1"
          >
            {Array.from({ length: days.leading }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {days.cells.map(({ day, gregorian }) => {
              const out = isOutOfRange(gregorian);
              const closed = closedSet.has(gregorian);
              const partial = !closed && partialSet.has(gregorian);
              const selected = gregorian === value;
              const isToday = gregorian === today;
              const j = toJalali(toDate(gregorian));
              const dayLabel = `${fa(j.jd)} ${jalaliMonths[j.jm - 1]} ${fa(j.jy)}`;
              const stateLabel = isToday
                ? "امروز"
                : closed
                  ? "تعطیل نانوایی"
                  : partial
                    ? "برخی بازه‌ها بسته است"
                    : "";
              const ariaText = `${dayLabel}${stateLabel ? ` — ${stateLabel}` : ""}${out ? " — خارج از بازهٔ مجاز" : ""}`;
              const tone = selected
                ? "bg-tart-red text-white shadow-[0_4px_12px_rgba(217,38,38,.28)]"
                : out
                  ? "cursor-not-allowed text-tart-charcoal/25"
                  : closed
                    ? "cursor-not-allowed bg-tart-red/8 text-tart-red-dark"
                    : isToday
                      ? "bg-tart-red/8 text-tart-red-dark ring-2 ring-inset ring-tart-red hover:bg-tart-red/15"
                      : "text-tart-charcoal hover:bg-tart-cream";
              return (
                <button
                  key={gregorian}
                  type="button"
                  data-date={gregorian}
                  disabled={out}
                  aria-disabled={out || closed}
                  aria-pressed={selected}
                  aria-label={ariaText}
                  title={stateLabel ? `${dayLabel} — ${stateLabel}` : dayLabel}
                  onClick={() => {
                    if (closed) return;
                    select(gregorian);
                  }}
                  className={`relative flex min-h-[2.75rem] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red ${tone}`}
                >
                  <span className={closed ? "line-through decoration-2" : ""}>{fa(day)}</span>
                  {isToday && <span className="text-[8px] font-extrabold leading-none">امروز</span>}
                  {!isToday && closed && <span className="text-[8px] font-extrabold leading-none">تعطیل</span>}
                  {!isToday && !closed && partial && (
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tart-gold" />
                  )}
                </button>
              );
            })}
          </div>

          {showClosures && (
            <div className="mt-2 space-y-1 border-t border-tart-charcoal/8 pt-2 text-[10px] font-bold leading-5 text-tart-muted">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-4 w-4 rounded-md border-2 border-tart-red bg-tart-red/8" />
                  امروز
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="grid h-4 w-4 place-items-center rounded-md bg-tart-red/10 text-[9px] leading-none text-tart-red-dark line-through"
                  >
                    ۳
                  </span>
                  تعطیل نانوایی
                </span>
                {hasPartial && (
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tart-gold" />
                    برخی بازه‌ها بسته
                  </span>
                )}
              </div>
              {closureState === "loading" && (
                <p role="status" aria-live="polite">در حال بررسی روزهای تعطیل…</p>
              )}
              {closureState === "error" && (
                <p role="status" aria-live="polite">روزهای تعطیل بررسی نشد؛ روز را با دقت انتخاب کنید.</p>
              )}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-tart-charcoal/8 pt-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => selectIfOpen(today)}
                disabled={isOutOfRange(today) || closedSet.has(today)}
                title={closedSet.has(today) ? `امروز (${jalaliDisplayLong(today)}) تعطیل است` : undefined}
                className="rounded-full px-3 py-1.5 text-[11px] font-bold text-tart-red-dark hover:bg-tart-red/8 disabled:opacity-40"
              >
                امروز
              </button>
              {nextOpen && (
                <button
                  type="button"
                  onClick={() => selectIfOpen(nextOpen)}
                  title={`تحویل: ${jalaliDisplayLong(nextOpen)}`}
                  className="rounded-full bg-tart-red/8 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/15"
                >
                  {nextOpen === addDays(today, 1) ? "فردا" : "روز بعدی باز"}
                </button>
              )}
            </div>
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="rounded-full px-3 py-1.5 text-[11px] font-bold text-tart-muted hover:bg-tart-cream"
              >
                پاک کردن
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
