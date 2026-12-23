import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali, isJalaliLeap, jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { tehranToday } from "@/lib/admin/tehran";
import { deliveryClosureState } from "@/lib/delivery-closures";
import { AdminPageHeader } from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "تقویم سفارش‌ها | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const WEEKDAY_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** جلالی → میلادی YYYY-MM-DD برای کوئری و پیوندها */
function gregorianString(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return `${gy}-${pad(gm)}-${pad(gd)}`;
}

function monthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

/** ستون شمسی روز (شنبه = ۰) برای چیدمان راست‌به‌چپ */
function weekdayColumn(gregorian: string): number {
  const date = new Date(`${gregorian}T12:00:00Z`);
  return (date.getUTCDay() + 1) % 7;
}

function shiftMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  let month = jm + delta;
  let year = jy;
  if (month < 1) {
    month = 12;
    year -= 1;
  } else if (month > 12) {
    month = 1;
    year += 1;
  }
  return { jy: year, jm: month };
}

function jalaliLong(gregorian: string): string {
  return formatJalali(`${gregorian}T12:00:00+03:30`, true);
}

function monthUrl(jy: number, jm: number): string {
  return `/admin/orders/calendar?month=${jy}-${pad(jm)}`;
}

export default async function AdminOrdersCalendarPage({
  searchParams
}: {
  searchParams?: { month?: string };
}) {
  await requireAdmin("accountant");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  const todayJalali = toJalali(new Date(`${today}T12:00:00+03:30`));

  const rawMonth = (searchParams?.month ?? "").trim();
  const match = /^(\d{4})-(\d{1,2})$/.exec(rawMonth);
  let jy = todayJalali.jy;
  let jm = todayJalali.jm;
  if (match) {
    const parsedYear = Number(match[1]);
    const parsedMonth = Number(match[2]);
    if (parsedYear >= 1300 && parsedYear <= 1500 && parsedMonth >= 1 && parsedMonth <= 12) {
      jy = parsedYear;
      jm = parsedMonth;
    }
  }
  const length = monthLength(jy, jm);
  const first = gregorianString(jy, jm, 1);
  const last = gregorianString(jy, jm, length);
  const isCurrentMonth = todayJalali.jy === jy && todayJalali.jm === jm;

  let loadError = "";
  const byDate = new Map<string, { count: number; total: number }>();
  let closedSet = new Set<string>();
  let partialSet = new Set<string>();

  if (!supabase) {
    loadError = missingConfigMessage();
  } else {
    const [ordersResult, blackoutsResult] = await Promise.all([
      supabase
        .from("orders")
        .select("delivery_date, status, total")
        .gte("delivery_date", first)
        .lte("delivery_date", last)
        .limit(5000),
      supabase
        .from("delivery_blackouts")
        .select("delivery_date, delivery_method, closed_slots")
        .gte("delivery_date", first)
        .lte("delivery_date", last)
    ]);

    if (ordersResult.error) {
      loadError = "خواندن سفارش‌های این ماه انجام نشد؛ دوباره تلاش کنید.";
    } else {
      for (const row of ordersResult.data ?? []) {
        const order = row as { delivery_date?: unknown; status?: unknown; total?: unknown };
        const date = String(order.delivery_date ?? "");
        const status = String(order.status ?? "");
        if (!date || status === "cancelled") continue;
        const current = byDate.get(date) ?? { count: 0, total: 0 };
        current.count += 1;
        current.total += Number(order.total) || 0;
        byDate.set(date, current);
      }
    }

    if (blackoutsResult.error) {
      if (!loadError) loadError = "خواندن روزهای تعطیل نانوایی انجام نشد؛ فقط شمار سفارش‌ها نمایش داده می‌شود.";
    } else {
      const state = deliveryClosureState(blackoutsResult.data ?? []);
      closedSet = new Set(state.closedDates);
      partialSet = new Set(state.partialDates);
    }
  }

  const totalOrders = [...byDate.values()].reduce((sum, entry) => sum + entry.count, 0);
  const totalRevenue = [...byDate.values()].reduce((sum, entry) => sum + entry.total, 0);
  const daysWithOrders = byDate.size;
  const closedInMonth = [...closedSet].filter((date) => date >= first && date <= last).length;

  const previous = shiftMonth(jy, jm, -1);
  const next = shiftMonth(jy, jm, 1);
  const leading = weekdayColumn(first);
  const cells = Array.from({ length }, (_, index) => {
    const day = index + 1;
    return { day, gregorian: gregorianString(jy, jm, day) };
  });

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="فروش و سفارش"
        title="تقویم سفارش‌ها"
        description={`${jalaliMonths[jm - 1]} ${faNumber(jy)} · ${faNumber(totalOrders)} سفارش در ${faNumber(daysWithOrders)} روز · امروز ${jalaliLong(today)}`}
        actions={
          <>
            <Link
              href="/admin/orders"
              className="inline-flex items-center rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              فهرست سفارش‌ها
            </Link>
            {!isCurrentMonth && (
              <Link
                href={monthUrl(todayJalali.jy, todayJalali.jm)}
                className="inline-flex items-center rounded-full border border-tart-red/25 bg-white px-5 py-3 text-sm font-bold text-tart-red-dark transition hover:bg-tart-red/8"
              >
                ماه جاری
              </Link>
            )}
            <Link
              href={`/admin/orders?date=${today}`}
              className="inline-flex items-center gap-2 rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
            >
              سفارش‌های امروز
            </Link>
          </>
        }
      />

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {missingConfigMessage()}
        </p>
      )}
      {loadError && (
        <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <section aria-label="سفارش‌های ماه" className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">سفارش‌های ماه</p>
          <strong className="mt-1 block font-nums text-2xl">{faNumber(totalOrders)}</strong>
          <span className="mt-1 block text-[11px] leading-5 text-tart-muted">
            در {faNumber(daysWithOrders)} روز · میانگین روزانه {faNumber(daysWithOrders ? Math.round(totalOrders / daysWithOrders) : 0)} سفارش
          </span>
        </section>
        <section aria-label="جمع مبلغ سفارش‌ها" className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">جمع مبلغ سفارش‌ها</p>
          <strong className="mt-1 block font-nums text-2xl">{formatToman(totalRevenue, false)}</strong>
          <span className="mt-1 block text-[11px] leading-5 text-tart-muted">همهٔ سفارش‌های لغونشدهٔ این ماه</span>
        </section>
        <section aria-label="روزهای تعطیل نانوایی" className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">روزهای تعطیل نانوایی</p>
          <strong className="mt-1 block font-nums text-2xl">{faNumber(closedInMonth)}</strong>
          <span className="mt-1 block text-[11px] leading-5 text-tart-muted">روزهایی که هر دو روش تحویل بسته است</span>
        </section>
      </div>

      <section
        aria-label="جابه‌جایی ماه"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <Link
          href={monthUrl(previous.jy, previous.jm)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          › {jalaliMonths[previous.jm - 1]} {faNumber(previous.jy)}
        </Link>
        <h2 className="text-base font-extrabold">
          {jalaliMonths[jm - 1]} {faNumber(jy)}
        </h2>
        <Link
          href={monthUrl(next.jy, next.jm)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          {jalaliMonths[next.jm - 1]} {faNumber(next.jy)} ‹
        </Link>
      </section>

      <section
        aria-label="روزهای ماه"
        className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-tart-muted" aria-hidden="true">
          {WEEKDAY_SHORT.map((weekday, index) => (
            <span key={WEEKDAY_SHORT[index]} title={WEEKDAYS[index]}>
              {weekday}
            </span>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: leading }, (_, index) => (
            <span key={`empty-${index}`} className="min-h-[4.25rem]" aria-hidden="true" />
          ))}
          {cells.map(({ day, gregorian }) => {
            const isToday = gregorian === today;
            const closed = closedSet.has(gregorian);
            const partial = !closed && partialSet.has(gregorian);
            const stats = byDate.get(gregorian);
            const count = stats?.count ?? 0;
            const dayLabel = faNumber(day);
            const dateLabel = jalaliLong(gregorian);
            const states = [
              closed ? "تعطیل نانوایی" : "",
              isToday ? "امروز" : "",
              partial ? "برخی بازه‌ها بسته است" : ""
            ].filter(Boolean).join("، ");
            const orderLabel = count > 0
              ? `${faNumber(count)} سفارش${stats ? ` — ${formatToman(stats.total, false)}` : ""}`
              : "بدون سفارش";
            const aria = `${dateLabel}${states ? ` — ${states}` : ""} — ${orderLabel}`;
            const base =
              "relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-center transition";

            if (closed) {
              return (
                <div
                  key={gregorian}
                  role="group"
                  aria-label={aria}
                  title={aria}
                  className={`${base} cursor-not-allowed border-tart-red/15 bg-tart-red/8 text-tart-red-dark`}
                >
                  <span className="font-nums text-sm font-extrabold line-through">{dayLabel}</span>
                  <span className="text-[9px] font-extrabold leading-none">تعطیل</span>
                  {isToday && <span className="text-[8px] font-bold leading-none">امروز</span>}
                  {count > 0 && (
                    <span className="rounded-full bg-white/75 px-1.5 py-0.5 text-[9px] font-bold">
                      <span className="font-nums">{faNumber(count)}</span>
                      <span className="hidden sm:inline"> سفارش</span>
                    </span>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={gregorian}
                href={`/admin/orders?date=${gregorian}`}
                aria-label={aria}
                title={aria}
                className={`${base} ${
                  isToday
                    ? "border-tart-red bg-tart-red/8 text-tart-red-dark ring-2 ring-inset ring-tart-red hover:bg-tart-red/15"
                    : count > 0
                      ? "border-tart-charcoal/8 bg-white text-tart-charcoal hover:border-tart-red/40 hover:bg-tart-cream"
                      : "border-tart-charcoal/6 bg-tart-cream/40 text-tart-muted hover:border-tart-red/30 hover:bg-tart-cream"
                }`}
              >
                {partial && (
                  <span aria-hidden="true" className="absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-tart-gold" />
                )}
                <span className="font-nums text-sm font-extrabold">{dayLabel}</span>
                {isToday && <span className="text-[9px] font-extrabold leading-none">امروز</span>}
                {count > 0 ? (
                  <span className="rounded-full bg-tart-red/10 px-1.5 py-0.5 text-[9px] font-bold text-tart-red-dark">
                    <span className="font-nums">{faNumber(count)}</span>
                    <span className="hidden sm:inline"> سفارش</span>
                  </span>
                ) : !isToday ? (
                  <span className="text-[9px] font-bold leading-none text-tart-muted">بی‌سفارش</span>
                ) : null}
              </Link>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-tart-charcoal/8 pt-3 text-[11px] font-bold leading-5 text-tart-muted">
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
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-4 w-4 rounded-md bg-tart-red/10" />
            کاشی سرخ با عدد = تعداد سفارش آن روز
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tart-gold" />
            برخی بازه‌ها بسته
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-6 text-tart-muted">
          روی هر روز کلیک کنید تا سفارش‌های همان روز در فهرست دیده شوند؛ روزهای تعطیل نانوایی قابل انتخاب نیستند و سفارش‌های لغوشده در شمارش نیامده‌اند.
        </p>
      </section>
    </div>
  );
}
