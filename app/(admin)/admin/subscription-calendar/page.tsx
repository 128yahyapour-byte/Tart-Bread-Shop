import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali, isJalaliLeap, jalaliMonths, toGregorian, toJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import { tehranToday } from "@/lib/admin/tehran";
import { deliveryClosureState } from "@/lib/delivery-closures";
import { AdminPageHeader } from "@/components/admin/AdminPageChrome";
import SubscriptionCalendarBoard, { type SubscriptionCalendarDay } from "@/components/admin/SubscriptionCalendarBoard";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "تقویم تحویل اشتراک‌ها | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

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

function jalaliLong(gregorian: string): string {
  return formatJalali(`${gregorian}T12:00:00+03:30`, true);
}

export default async function AdminSubscriptionCalendarPage({
  searchParams
}: {
  searchParams?: { month?: string };
}) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  const todayJalali = toJalali(new Date(`${today}T12:00:00+03:30`));

  /* فقط دو نمای «ماه جاری» و «ماه بعد»؛ هر مقدار دیگری به ماه جاری برمی‌گردد */
  const rawMonth = (searchParams?.month ?? "").trim();
  const viewOffset = rawMonth === "1" ? 1 : 0;

  const jy = todayJalali.jy + (todayJalali.jm + viewOffset > 12 ? 1 : 0);
  const jm = ((todayJalali.jm + viewOffset - 1) % 12) + 1;
  const length = monthLength(jy, jm);
  const first = gregorianString(jy, jm, 1);
  const last = gregorianString(jy, jm, length);

  let loadError = "";
  const dayDue = new Map<string, { id: string; name: string; phone: string; slot: string; method: "pickup" | "courier"; cadence: "weekly" | "monthly"; itemCount: number }[]>();
  let activeCount = 0;
  let closedSet = new Set<string>();
  let partialSet = new Set<string>();

  if (!supabase) {
    loadError = missingConfigMessage();
  } else {
    const [subsResult, itemsResult, blackoutsResult] = await Promise.all([
      supabase
        .from("bread_subscriptions")
        .select("id, customer_id, cadence, weekday, day_of_month, delivery_method, delivery_time_slot, skip_next_date, status")
        .neq("status", "cancelled")
        .order("created_at")
        .limit(1000),
      supabase
        .from("bread_subscription_items")
        .select("subscription_id, qty"),
      supabase
        .from("delivery_blackouts")
        .select("delivery_date, delivery_method, closed_slots")
        .gte("delivery_date", first)
        .lte("delivery_date", last)
    ]);

    if (subsResult.error || itemsResult.error) {
      loadError = "خواندن اشتراک‌های نان انجام نشد؛ دوباره تلاش کنید.";
    } else {
      const rows = (subsResult.data ?? []) as {
        id: string;
        customer_id: string;
        status: string;
        cadence: string | null;
        weekday: number | null;
        day_of_month: number | null;
        delivery_method: string;
        delivery_time_slot: string;
        skip_next_date: string | null;
      }[];
      const activeRows = rows.filter((row) => row.status === "active");
      activeCount = activeRows.length;

      const itemCounts = new Map<string, number>();
      for (const item of (itemsResult.data ?? []) as { subscription_id: string; qty: number }[]) {
        itemCounts.set(item.subscription_id, (itemCounts.get(item.subscription_id) ?? 0) + (Number(item.qty) || 0));
      }

      const customerIds = [...new Set(activeRows.map((row) => row.customer_id))];
      const customerById = new Map<string, { full_name: string | null; phone: string | null }>();
      if (customerIds.length) {
        const { data: customers } = await supabase
          .from("customers")
          .select("id, full_name, phone")
          .in("id", customerIds);
        for (const customer of (customers ?? []) as { id: string; full_name: string | null; phone: string | null }[]) {
          customerById.set(customer.id, customer);
        }
      }

      for (const row of activeRows) {
        const customer = customerById.get(row.customer_id);
        const monthly = (row.cadence ?? "weekly") === "monthly";
        const weekday = monthly ? null : Number(row.weekday ?? -1);
        const dayOfMonth = monthly ? Number(row.day_of_month ?? 0) : null;
        for (let day = 1; day <= length; day += 1) {
          const date = gregorianString(jy, jm, day);
          if (row.skip_next_date === date) continue;
          const due = monthly
            ? dayOfMonth !== null && dayOfMonth === day
            : weekday !== null && weekday >= 0 && weekday <= 6 && weekday === weekdayColumn(date);
          if (!due) continue;
          const list = dayDue.get(date) ?? [];
          list.push({
            id: row.id,
            name: customer?.full_name ?? "—",
            phone: customer?.phone ?? "",
            slot: row.delivery_time_slot ?? "",
            method: row.delivery_method === "courier" ? "courier" : "pickup",
            cadence: monthly ? "monthly" : "weekly",
            itemCount: itemCounts.get(row.id) ?? 0
          });
          dayDue.set(date, list);
        }
      }
    }

    if (!blackoutsResult.error) {
      const state = deliveryClosureState(blackoutsResult.data ?? []);
      closedSet = new Set(state.closedDates);
      partialSet = new Set(state.partialDates);
    }
  }

  const leading = weekdayColumn(first);
  const days: SubscriptionCalendarDay[] = Array.from({ length }, (_, index) => {
    const day = index + 1;
    const date = gregorianString(jy, jm, day);
    const due = dayDue.get(date) ?? [];
    return {
      date,
      day,
      column: weekdayColumn(date),
      closed: closedSet.has(date),
      partial: !closedSet.has(date) && partialSet.has(date),
      dateLabel: jalaliLong(date),
      due
    };
  });

  const monthDueCount = days.reduce((sum, day) => sum + day.due.length, 0);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="فروش و سفارش"
        title="تقویم تحویل اشتراک‌ها"
        description={`${jalaliMonths[jm - 1]} ${faNumber(jy)} · ${faNumber(monthDueCount)} تحویل اشتراک در این ماه · امروز ${jalaliLong(today)}`}
        actions={
          <Link
            href="/admin/subscriptions"
            className="inline-flex items-center rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
          >
            فهرست اشتراک‌ها و پیش‌نویس‌ها
          </Link>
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

      <SubscriptionCalendarBoard
        monthLabel={`${jalaliMonths[jm - 1]} ${faNumber(jy)}`}
        monthDueCount={monthDueCount}
        activeCount={activeCount}
        today={today}
        viewOffset={viewOffset}
        currentHref="/admin/subscription-calendar"
        nextHref="/admin/subscription-calendar?month=1"
        draftBoardHref="/admin/subscriptions"
        leading={leading}
        days={days}
      />
    </div>
  );
}
