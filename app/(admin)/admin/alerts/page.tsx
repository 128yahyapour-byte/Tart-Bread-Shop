import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import { loadAdminAlerts, type AdminAlertsData, type AdminAlertRow } from "@/lib/admin-alerts";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "هشدارهای امروز | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
      <path d="M12 4 3.5 19h17L12 4Z" />
      <path d="M12 9.5v4.2" />
      <circle cx="12" cy="16.6" r=".75" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SafeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-12 w-12">
      <path d="M14 20a10 10 0 0 1 20 0c0 7 2.4 9.6 3.5 10.5H10.5C11.6 29.6 14 27 14 20Z" />
      <path d="M20 36a4 4 0 0 0 8 0" />
      <path d="M24 8v2" />
    </svg>
  );
}

function AlertRow({ row, alerting }: { row: AdminAlertRow; alerting: boolean }) {
  return (
    <li
      className={`rounded-2xl border bg-white p-4 shadow-[0_4px_16px_rgba(26,26,26,.04)] ${alerting ? "border-tart-red/15" : "border-tart-charcoal/6"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${alerting ? "bg-tart-red/8 text-tart-red" : "bg-tart-charcoal/5 text-tart-muted"}`}
          >
            {alerting ? <WarningIcon /> : <SafeIcon />}
          </span>
          <div className="min-w-0">
            <h2 className={`text-sm font-extrabold ${alerting ? "" : "text-tart-muted"}`}>{row.title}</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">{alerting ? row.detail : "موردی نیست."}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {alerting ? (
            <span className="rounded-full bg-tart-red px-2.5 py-0.5 font-nums text-[11px] font-bold text-white">
              {faNumber(row.count)}
            </span>
          ) : null}
          <Link
            href={row.href}
            className={`text-[11px] font-bold ${alerting ? "text-tart-red-dark" : "text-tart-muted"}`}
          >
            {alerting ? "رفتن ←" : "صفحه ←"}
          </Link>
        </div>
      </div>
    </li>
  );
}

export default async function AdminAlertsPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let data: AdminAlertsData | null = null;
  let loadError: string | null = null;

  if (!supabase) {
    loadError = missingConfigMessage();
  } else {
    try {
      data = await loadAdminAlerts(supabase, today);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "خواندن هشدارهای امروز انجام نشد؛ دوباره تلاش کنید.";
    }
  }

  const rows = data?.rows ?? [];
  const alertRows = rows.filter((row) => row.count > 0);
  const safeRows = rows.filter((row) => row.count === 0);
  const totalAlerts = alertRows.reduce((sum, row) => sum + row.count, 0);
  const errors = data?.errors ?? [];
  const dayLabel = formatJalali(`${(data?.today ?? today)}T12:00:00+03:30`, true);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">پنل مدیریت</p>
        <h1 className="mt-1 text-2xl font-extrabold">هشدارهای امروز</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
          هر هشدار از داده‌های موجود روی سرور حساب می‌شود؛ شمارش‌ها و پیوند هر ردیف به صفحهٔ مربوط است.
        </p>
      </header>

      <section
        className="rounded-2xl border border-tart-red/15 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        aria-label="خلاصهٔ هشدارهای امروز"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-muted">تاریخ امروز تهران</p>
            <p className="mt-1 text-lg font-extrabold">{dayLabel}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-tart-muted">تعداد کل هشدارها</p>
            <p className="mt-1 font-nums text-3xl font-extrabold text-tart-red-dark">{faNumber(totalAlerts)}</p>
          </div>
        </div>
      </section>

      {loadError && (
        <p role="alert" className="rounded-2xl border border-tart-red/25 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      )}

      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          <p className="font-bold">بعضی هشدارهای امروز بارگذاری نشد:</p>
          <ul className="mt-1 list-inside list-disc text-xs leading-6">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {!loadError && data !== null && alertRows.length === 0 && errors.length === 0 ? (
        <section
          className="rounded-2xl border border-tart-charcoal/6 bg-white px-6 py-12 text-center shadow-[0_4px_24px_rgba(26,26,26,.05)]"
          aria-label="حالت بدون هشدار"
        >
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-tart-cream text-tart-muted">
            <BellIcon />
          </span>
          <p className="mt-4 text-base font-extrabold">امروز هشداری نیست</p>
          <p className="mt-1 text-xs leading-6 text-tart-muted">سفارش‌ها، کیفیت، موجودی، صندوق روز و اشتراک‌ها مرتب هستند.</p>
        </section>
      ) : alertRows.length > 0 ? (
        <ul className="space-y-3" aria-label="فهرست هشدارهای امروز">
          {alertRows.map((row) => (
            <AlertRow key={row.key} row={row} alerting />
          ))}
          {safeRows.map((row) => (
            <AlertRow key={row.key} row={row} alerting={false} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
