"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { isJalaliLeap, jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";

/**
 * تقویم انتخاب‌تاریخ شمسی (جلالی) هماهنگ با تقویم ایران.
 * مقدار ورودی و خروجی همان رشتهٔ استاندارد میلادی YYYY-MM-DD است تا منطق سرور
 * دست‌نخورده بماند؛ همهٔ نمایش‌ها (ماه، روز، روزهای هفته با شروع از شنبه و ارقام)
 * به‌طور کامل شمسی و فارسی است. منطقهٔ زمانی مرجع: تهران.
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
  ariaLabel = "انتخاب تاریخ"
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const view = useMemo(() => {
    if (valid) return toJalali(toDate(value));
    if (min && /^\d{4}-\d{2}-\d{2}$/.test(min)) return toJalali(toDate(min));
    return toJalali(new Date());
  }, [min, valid, value]);
  const [viewYear, setViewYear] = useState(view.jy);
  const [viewMonth, setViewMonth] = useState(view.jm);

  // وقتی مقدار از بیرون تغییر می‌کند، نمای تقویم هم هم‌راستا شود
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
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const today = tehranTodayString();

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
    setViewMonth(month);
    setViewYear(year);
  }

  function isDisabled(gregorian: string): boolean {
    if (min && gregorian < min) return true;
    if (max && gregorian > max) return true;
    return false;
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((current) => !current)}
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
          className="absolute z-50 mt-2 w-72 rounded-2xl border border-tart-charcoal/10 bg-white p-3 shadow-[0_16px_48px_rgba(26,26,26,.18)]"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="ماه قبل"
              className="rounded-lg px-2 py-1 text-sm font-bold text-tart-charcoal hover:bg-tart-cream"
            >
              ›
            </button>
            <strong className="font-nums text-sm">
              {jalaliMonths[viewMonth - 1]} {fa(viewYear)}
            </strong>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="ماه بعد"
              className="rounded-lg px-2 py-1 text-sm font-bold text-tart-charcoal hover:bg-tart-cream"
            >
              ‹
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-tart-muted">
            {WEEKDAYS.map((weekday, index) => (
              <span key={`${weekday}-${index}`}>{weekday}</span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: days.leading }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {days.cells.map(({ day, gregorian }) => {
              const disabled = isDisabled(gregorian);
              const selected = gregorian === value;
              const isToday = gregorian === today;
              return (
                <button
                  key={gregorian}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(gregorian);
                    setOpen(false);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    selected
                      ? "bg-tart-red text-white"
                      : disabled
                        ? "cursor-not-allowed text-tart-charcoal/25"
                        : isToday
                          ? "bg-tart-wheat/60 text-tart-charcoal hover:bg-tart-red/10"
                          : "text-tart-charcoal hover:bg-tart-cream"
                  }`}
                >
                  {fa(day)}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-tart-charcoal/8 pt-2">
            <button
              type="button"
              onClick={() => {
                if (!isDisabled(today)) {
                  onChange(today);
                  setViewYear(toJalali(toDate(today)).jy);
                  setViewMonth(toJalali(toDate(today)).jm);
                  setOpen(false);
                }
              }}
              disabled={isDisabled(today)}
              className="rounded-full px-3 py-1.5 text-[11px] font-bold text-tart-red-dark hover:bg-tart-red/8 disabled:opacity-40"
            >
              امروز
            </button>
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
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
