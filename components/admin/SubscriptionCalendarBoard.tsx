"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { faNumber } from "@/lib/money";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const WEEKDAY_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

export type SubscriptionCalendarDue = {
  id: string;
  name: string;
  phone: string;
  slot: string;
  method: "pickup" | "courier";
  cadence: "weekly" | "monthly";
  itemCount: number;
};

export type SubscriptionCalendarDay = {
  date: string;
  day: number;
  column: number;
  closed: boolean;
  partial: boolean;
  dateLabel: string;
  due: SubscriptionCalendarDue[];
};

/**
 * تقویم تحویل اشتراک‌ها: جدول ماه با چیپ دورهٔ هر روز، روزهای بسته، پنل کشوی
 * مشتریان همان روز و نسخهٔ چاپی لیست روزانهٔ پخت اشتراک. در موبایل، ردیف‌های
 * هفتگی به‌صورت افقی اسکرول می‌شوند.
 */
export default function SubscriptionCalendarBoard({
  monthLabel,
  monthDueCount,
  activeCount,
  today,
  viewOffset,
  currentHref,
  nextHref,
  draftBoardHref,
  leading,
  days
}: {
  monthLabel: string;
  monthDueCount: number;
  activeCount: number;
  today: string;
  viewOffset: number;
  currentHref: string;
  nextHref: string;
  draftBoardHref: string;
  leading: number;
  days: SubscriptionCalendarDay[];
}) {
  const [openDate, setOpenDate] = useState<string | null>(null);

  useEffect(() => {
    setOpenDate(null);
  }, [monthLabel]);

  useEffect(() => {
    if (!openDate) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenDate(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openDate]);

  const openDay = days.find((day) => day.date === openDate) ?? null;

  return (
    <div className="space-y-5">
      {/* کارت‌های خلاصه */}
      <div className="grid gap-3 sm:grid-cols-2">
        <section aria-label="تحویل‌های این ماه" className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">تحویل‌های این ماه</p>
          <strong className="mt-1 block font-nums text-2xl">{faNumber(monthDueCount)}</strong>
          <span className="mt-1 block text-[11px] leading-5 text-tart-muted">جمع اشتراک‌های موعود روزهای این ماه</span>
        </section>
        <section aria-label="اشتراک‌های فعال" className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">اشتراک‌های فعال</p>
          <strong className="mt-1 block font-nums text-2xl">{faNumber(activeCount)}</strong>
          <span className="mt-1 block text-[11px] leading-5 text-tart-muted">هفتگی و ماهانه؛ اشتراک‌های متوقف و لغوشده شمرده نمی‌شوند</span>
        </section>
      </div>

      {/* جابه‌جایی ماه: دو دکمهٔ ماه جاری و ماه بعد */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)] print:hidden">
        <Link
          href={currentHref}
          aria-current={viewOffset === 0 ? "page" : undefined}
          className={`inline-flex min-h-10 items-center rounded-full px-5 py-2 text-xs font-bold transition ${
            viewOffset === 0
              ? "bg-tart-red text-white shadow-[0_6px_18px_rgba(217,38,38,.25)] hover:bg-tart-red-dark"
              : "border border-tart-charcoal/10 bg-tart-cream text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
          }`}
        >
          ماه جاری
        </Link>
        <Link
          href={nextHref}
          aria-current={viewOffset === 1 ? "page" : undefined}
          className={`inline-flex min-h-10 items-center rounded-full px-5 py-2 text-xs font-bold transition ${
            viewOffset === 1
              ? "bg-tart-red text-white shadow-[0_6px_18px_rgba(217,38,38,.25)] hover:bg-tart-red-dark"
              : "border border-tart-charcoal/10 bg-tart-cream text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
          }`}
        >
          ماه بعد
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="mr-auto inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-white px-5 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          چاپ لیست روزانه
        </button>
      </div>

      {/* تقویم ماه */}
      <section
        aria-label="تقویم ماه"
        className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] print:border-0 print:shadow-none"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-extrabold">{monthLabel}</h2>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-[11px] font-bold text-tart-muted print:hidden">
            برای دیدن مشتریان هر روز روی خانهٔ آن بزنید
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <div className="min-w-[640px] print:min-w-0">
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-tart-muted" aria-hidden="true">
              {WEEKDAY_SHORT.map((weekday, index) => (
                <span key={WEEKDAY_SHORT[index]} title={WEEKDAYS[index]}>
                  {weekday}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {Array.from({ length: leading }, (_, index) => (
                <span key={`empty-${index}`} className="min-h-[5.5rem]" aria-hidden="true" />
              ))}
              {days.map((day) => {
                const isToday = day.date === today;
                const monthlyCount = day.due.filter((entry) => entry.cadence === "monthly").length;
                const weeklyCount = day.due.filter((entry) => entry.cadence === "weekly").length;
                const itemCount = day.due.reduce((sum, entry) => sum + entry.itemCount, 0);
                const base =
                  "relative flex min-h-[5.5rem] flex-col items-start gap-1 rounded-xl border px-2 py-2 text-right transition";

                if (day.closed) {
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setOpenDate(day.date)}
                      aria-label={`${day.dateLabel} — بسته`}
                      title={`${day.dateLabel} — روز بسته است`}
                      className={`${base} cursor-pointer border-tart-red/15 bg-tart-charcoal/5 text-tart-muted hover:bg-tart-charcoal/10 ${
                        isToday ? "ring-2 ring-inset ring-tart-red" : ""
                      }`}
                    >
                      <span className="font-nums text-sm font-extrabold line-through">{faNumber(day.day)}</span>
                      <span className="rounded-full bg-tart-charcoal/10 px-2 py-0.5 text-[9px] font-extrabold leading-none">بسته</span>
                      {isToday && <span className="text-[9px] font-bold leading-none">امروز</span>}
                    </button>
                  );
                }

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setOpenDate(day.date)}
                    aria-label={`${day.dateLabel} — ${faNumber(day.due.length)} اشتراک${itemCount ? ` — ${faNumber(itemCount)} نان` : ""}`}
                    title={`${day.dateLabel} — ${faNumber(day.due.length)} اشتراک`}
                    className={`${base} ${
                      isToday
                        ? "border-tart-red bg-tart-red/5 text-tart-red-dark ring-2 ring-inset ring-tart-red hover:bg-tart-red/10"
                        : day.due.length
                          ? "border-tart-charcoal/8 bg-white text-tart-charcoal hover:border-tart-red/40 hover:bg-tart-cream"
                          : "border-tart-charcoal/6 bg-tart-cream/40 text-tart-muted hover:border-tart-red/30 hover:bg-tart-cream"
                    }`}
                  >
                    <span className="font-nums text-sm font-extrabold">{faNumber(day.day)}</span>
                    {isToday && <span className="-mt-1 text-[9px] font-extrabold leading-none">امروز</span>}
                    {day.partial && (
                      <span aria-hidden="true" className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-tart-gold" />
                    )}
                    {monthlyCount > 0 && (
                      <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[9px] font-extrabold text-tart-red-dark">
                        ماهانه{monthlyCount > 1 ? ` · ${faNumber(monthlyCount)}` : ""}
                      </span>
                    )}
                    {weeklyCount > 0 && (
                      <span className="rounded-full bg-tart-charcoal/8 px-2 py-0.5 text-[9px] font-extrabold text-tart-charcoal">
                        هفتگی{weeklyCount > 1 ? ` · ${faNumber(weeklyCount)}` : ""}
                      </span>
                    )}
                    {itemCount > 0 && (
                      <span className="mt-auto font-nums text-[9px] font-bold text-tart-muted">≈ {faNumber(itemCount)} نان</span>
                    )}
                    {day.due.length === 0 && !isToday && (
                      <span className="mt-auto text-[9px] font-bold leading-none text-tart-muted">بی‌اشتراک</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-tart-charcoal/8 pt-3 text-[11px] font-bold leading-5 text-tart-muted print:hidden">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-md border border-tart-charcoal/20 bg-tart-charcoal/8" />
            هفتگی
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-md border border-tart-red/30 bg-tart-red/10" />
            ماهانه
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-md border border-tart-charcoal/20 bg-tart-charcoal/5 line-through" />
            روز بسته
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tart-gold" />
            برخی روش‌ها یا بازه‌ها بسته است
          </span>
        </div>
      </section>

      {/* نسخهٔ چاپی: لیست روزانهٔ پخت اشتراک */}
      <div className="hidden print:block">
        <div className="p-2 text-center">
          <strong className="block text-xl font-black text-tart-red">نان تارت</strong>
          <p className="mt-1 font-latin text-[10px] font-bold tracking-[0.22em] text-tart-charcoal/60">TART BREAD</p>
          <p className="mt-3 text-sm font-extrabold">لیست روزانهٔ پخت اشتراک‌ها — {monthLabel}</p>
        </div>
        <ol className="mt-4 space-y-4 border-t border-tart-charcoal/20 pt-4">
          {days.map((day) => (
            <li key={day.date}>
              <p className="text-sm font-extrabold">
                {day.dateLabel}
                {day.date === today ? " (امروز)" : ""}
                {day.closed ? " — روز بسته" : ""}
                {day.due.length === 0 ? " — بدون اشتراک" : ` — ${faNumber(day.due.length)} اشتراک`}
              </p>
              {day.due.length > 0 && (
                <ul className="mt-1 space-y-0.5 border-r-2 border-tart-charcoal/15 pr-3 text-xs leading-6">
                  {day.due.map((entry) => (
                    <li key={`${day.date}-${entry.id}`}>
                      {entry.name}
                      {entry.phone ? ` · ${entry.phone}` : ""} · {entry.slot} ·{" "}
                      {entry.method === "pickup" ? "حضوری" : "پیک"} · {entry.cadence === "monthly" ? "ماهانه" : "هفتگی"} ·{" "}
                      <span className="font-nums">≈ {faNumber(entry.itemCount)} نان</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </div>

      {/* پنل کشوی مشتریان روز از سمت چپ */}
      {openDay && (
        <div className="fixed inset-0 z-40 print:hidden" role="dialog" aria-modal="true" aria-label={`مشتریان ${openDay.dateLabel}`}>
          <div className="absolute inset-0 bg-tart-charcoal/60" onClick={() => setOpenDate(null)} />
          <div className="absolute inset-y-0 left-0 flex w-full max-w-sm flex-col bg-tart-cream shadow-[0_0_60px_rgba(26,26,26,.35)]">
            <div className="flex items-start justify-between gap-3 border-b border-tart-charcoal/10 bg-white p-4">
              <div className="min-w-0">
                <p className="text-xs font-bold text-tart-red-dark">تحویل اشتراک‌ها</p>
                <h3 className="mt-1 truncate text-base font-extrabold">{openDay.dateLabel}</h3>
                {openDay.closed && (
                  <p className="mt-1 text-[11px] font-bold leading-5 text-tart-red-dark">این روز بسته است؛ سفارشی ثبت نمی‌شود.</p>
                )}
                {!openDay.closed && openDay.partial && (
                  <p className="mt-1 text-[11px] font-bold leading-5 text-tart-brown">برخی روش‌ها یا بازه‌های این روز بسته است.</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpenDate(null)}
                aria-label="بستن"
                className="grid h-10 w-10 flex-none place-items-center rounded-full bg-tart-cream text-xl leading-none text-tart-charcoal transition hover:bg-tart-red/10 hover:text-tart-red-dark"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {openDay.due.length === 0 ? (
                <AdminEmptyState
                  title={openDay.closed ? "روز بسته است؛ اشتراکی موعود نیست." : "برای این روز اشتراکی موعود نیست."}
                  description={
                    openDay.closed
                      ? "این روز در تقویم تحویل بسته شده است."
                      : "اشتراک‌های هفتگی و ماهانه‌ای که این روز موعد تحویلشان است، با مشخصات مشتری این‌جا فهرست می‌شوند."
                  }
                  action={{ label: "بستن", onClick: () => setOpenDate(null) }}
                />
              ) : (
                <ul className="space-y-2">
                  {openDay.due.map((entry) => (
                    <li key={entry.id} className="rounded-xl border border-tart-charcoal/8 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-sm font-extrabold">{entry.name}</strong>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[9px] font-extrabold ${
                            entry.cadence === "monthly"
                              ? "bg-tart-red/10 text-tart-red-dark"
                              : "bg-tart-charcoal/8 text-tart-charcoal"
                          }`}
                        >
                          {entry.cadence === "monthly" ? "ماهانه" : "هفتگی"}
                        </span>
                      </div>
                      <p className="mt-1 font-nums text-[11px] leading-6 text-tart-muted" dir="ltr">
                        {entry.phone}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-6 text-tart-muted">
                        {entry.slot} · {entry.method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"} ·{" "}
                        <span className="font-nums">≈ {faNumber(entry.itemCount)} نان</span>
                      </p>
                      <Link
                        href={draftBoardHref}
                        className="mt-2 inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                      >
                        رفتن به پیش‌نویس‌ها ←
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-tart-charcoal/10 bg-white p-4 text-center print:hidden">
              <p className="text-[11px] leading-6 text-tart-muted">
                جمع این روز: <span className="font-nums font-bold text-tart-charcoal">{faNumber(openDay.due.length)}</span> اشتراک ·{" "}
                <span className="font-nums font-bold text-tart-charcoal">
                  ≈ {faNumber(openDay.due.reduce((sum, entry) => sum + entry.itemCount, 0))}
                </span>{" "}
                نان
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
