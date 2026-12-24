import Link from "next/link";
import type { ReactNode } from "react";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { hasAdminPermission, ROLE_LABELS } from "@/lib/auth/permissions";
import { tehranToday } from "@/lib/admin/tehran";
import { loadAdminDashboard, type AdminDashboardData, type KpiComparison } from "@/lib/admin-dashboard";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import SalesChart from "@/components/admin/SalesChart";

export const dynamic = "force-dynamic";
export const metadata = { title: "داشبورد مدیریت | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};
const paymentLabels: Record<string, string> = {
  pending: "در انتظار پرداخت", paid: "پرداخت‌شده", failed: "ناموفق",
  refunded: "برگشت‌خورده", partially_refunded: "برگشت جزئی"
};

const quickLinks: { href: string; label: string; permission: string }[] = [
  { href: "/admin/orders", label: "سفارش‌ها", permission: "orders.view" },
  { href: "/admin/orders/phone", label: "ثبت سفارش تلفنی", permission: "orders.create_phone" },
  { href: "/admin/bake-board", label: "تختهٔ پخت امروز", permission: "bake_board.view" },
  { href: "/admin/quality", label: "کنترل کیفیت نان", permission: "quality.view" },
  { href: "/admin/cash-drawer", label: "صندوق روز", permission: "cash_drawer.view" },
  { href: "/admin/reports", label: "گزارش‌ها", permission: "reports.view" },
  { href: "/admin/products", label: "محصولات", permission: "products.view" },
  { href: "/admin/inventory", label: "موجودی روزانه", permission: "inventory.view" },
  { href: "/admin/subscriptions", label: "اشتراک نان", permission: "subscriptions.view" },
  { href: "/admin/customers", label: "مشتریان", permission: "customers.view" },
  { href: "/admin/discounts", label: "تخفیف‌ها", permission: "discounts.view" },
  { href: "/admin/waste", label: "ضایعات نان", permission: "waste.view" },
  { href: "/admin/flour", label: "دفتر تحویل آرد", permission: "flour.view" },
  { href: "/admin/delivery-capacity", label: "ظرفیت تحویل", permission: "delivery_capacity.view" },
  { href: "/admin/delivery-blackouts", label: "روزهای بدون تحویل", permission: "delivery_blackouts.view" },
  { href: "/admin/blog", label: "مجله", permission: "blog.view" },
  { href: "/admin/pages", label: "صفحه‌های ثابت", permission: "pages.view" },
  { href: "/admin/faqs", label: "پرسش‌های متداول", permission: "faqs.view" },
  { href: "/admin/testimonials", label: "بازخورد مشتریان", permission: "testimonials.view" },
  { href: "/admin/reviews", label: "نظرهای محصولات", permission: "reviews.view" },
  { href: "/admin/settings", label: "تنظیمات", permission: "settings.view" },
  { href: "/admin/users", label: "دسترسی تیم", permission: "users.view" },
  { href: "/admin/permissions", label: "مجوزهای دسترسی", permission: "permissions.manage" },
  { href: "/admin/audit", label: "دفتر حسابرسی", permission: "audit.view" }
];

type DashboardAlert = { key: string; count: number; title: string; detail: string; href: string };

function changePercent(today: number, yesterday: number): { text: string; up: boolean } | null {
  if (yesterday === 0 && today === 0) return null;
  if (yesterday === 0) return { text: "از صفر شروع شد", up: true };
  const change = Math.round(((today - yesterday) / yesterday) * 100);
  return { text: `${change >= 0 ? "▲" : "▼"} ${faNumber(Math.abs(change))}٪ نسبت به دیروز`, up: change >= 0 };
}

function faAverage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("fa-IR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/**
 * خط مقایسهٔ کارت‌های KPI: فلش سبز/سرخ و درصد تغییر روی همان بازهٔ زمانی
 * دیروز؛ وقتی دیروز داده‌ای نبود پیام فارسی آرام به‌جای صفر گمراه‌کننده.
 */
function comparisonLine(comparison: KpiComparison): { text: string; tone: "up" | "down" | "quiet" } {
  const label = comparison.mode === "full-day" ? "کل دیروز" : "تا این ساعت دیروز";
  if (comparison.percent === null) {
    return {
      text: comparison.mode === "full-day" ? "دادهٔ دیروز برای مقایسه نیست" : "دادهٔ دیروز تا این ساعت نیست",
      tone: "quiet"
    };
  }
  const up = comparison.percent >= 0;
  return { text: `${up ? "▲" : "▼"} ${faNumber(Math.abs(comparison.percent))}٪ ${label}`, tone: up ? "up" : "down" };
}

type KpiCard = {
  label: string;
  value: string;
  href?: string;
  compare?: { text: string; tone: "up" | "down" | "quiet" };
  change?: { text: string; up: boolean } | null;
  sub?: string;
};

function SectionCard({
  title,
  hint,
  href,
  linkLabel = "مدیریت ←",
  children
}: {
  title: string;
  hint?: string;
  href?: string;
  linkLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className={`relative rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]${href ? " transition hover:border-tart-red/25" : ""}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold">
            {href ? (
              <Link
                href={href}
                className="after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-tart-red/40"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          {hint && <p className="mt-0.5 text-[11px] leading-5 text-tart-muted">{hint}</p>}
        </div>
        {href && (
          <span aria-hidden="true" className="shrink-0 text-xs font-bold text-tart-red-dark">
            {linkLabel}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function MiniStat({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "red" | "green" }) {
  return (
    <div className="rounded-xl bg-tart-cream px-3 py-2 text-center">
      <span className="block text-[10px] text-tart-muted">{label}</span>
      <strong className={`mt-0.5 block font-nums text-sm font-extrabold ${tone === "red" ? "text-tart-red-dark" : tone === "green" ? "text-tart-green" : ""}`}>
        {value}
      </strong>
    </div>
  );
}

export default async function AdminDashboardPage({
  searchParams
}: {
  searchParams?: { denied?: string };
}) {
  const admin = await requireAdmin("accountant");
  const supabase = getSupabaseAdmin();
  const configured = isSupabaseConfigured();
  const today = tehranToday();
  const can = (permission: string) => hasAdminPermission(admin, permission);
  const roleLabel = ROLE_LABELS[admin.role] ?? admin.role;

  let data: AdminDashboardData | null = null;
  let loadError: string | null = null;
  if (supabase) {
    try {
      data = await loadAdminDashboard(supabase, admin, today);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "خواندن داشبورد انجام نشد؛ دوباره تلاش کنید.";
    }
  }

  const visibleQuickLinks = quickLinks.filter((link) => can(link.permission));
  /* نوار اقدام سریع بالای داشبورد: پیوند به همان صفحه‌های موجود، بدون رفتار تازه */
  const quickActions = [
    can("orders.create_phone")
      ? { href: "/admin/orders/phone", label: "ثبت سفارش تلفنی", icon: "phone" as const }
      : null,
    can("orders.view")
      ? { href: "/admin/orders?receipt=pending", label: "تأیید رسید کارت‌به‌کارت", icon: "receipt" as const }
      : null,
    can("cash_drawer.view")
      ? { href: "/admin/cash-drawer", label: "بستن صندوق روز", icon: "cash" as const }
      : null,
    can("quality.view")
      ? { href: "/admin/quality", label: "ثبت کیفیت امروز", icon: "quality" as const }
      : null
  ].filter((action): action is { href: string; label: string; icon: "phone" | "receipt" | "cash" | "quality" } => Boolean(action));
  const headerActions = [
    can("orders.create_phone") ? { href: "/admin/orders/phone", label: "سفارش تلفنی", primary: true } : null,
    can("bake_board.view") ? { href: "/admin/bake-board", label: "تختهٔ پخت امروز", primary: false } : null,
    can("cash_drawer.view") ? { href: "/admin/cash-drawer", label: "صندوق روز", primary: false } : null,
    can("reports.view") ? { href: "/admin/reports", label: "گزارش‌ها", primary: false } : null
  ].filter((action): action is { href: string; label: string; primary: boolean } => Boolean(action));

  const alerts: DashboardAlert[] = [];
  if (data) {
    if (can("orders.view")) {
      if (data.kpis.newOrders > 0) {
        alerts.push({
          key: "new_orders",
          count: data.kpis.newOrders,
          title: "سفارش‌های جدید در انتظار تأیید",
          detail: "سفارش‌های تازه ثبت شده‌اند و هنوز تأیید نشده‌اند.",
          href: "/admin/orders?status=new"
        });
      }
      if (data.kpis.cardReceiptsPending > 0) {
        alerts.push({
          key: "card_receipts",
          count: data.kpis.cardReceiptsPending,
          title: "رسیدهای کارت‌به‌کارت در انتظار بررسی",
          detail: "رسید پرداخت این سفارش‌ها باید تأیید یا رد شود.",
          href: "/admin/orders"
        });
      }
    }
    if (can("quality.view") && data.quality) {
      if (data.quality.missing.length > 0) {
        alerts.push({
          key: "quality_missing",
          count: data.quality.missing.length,
          title: "محصول‌های بدون کنترل کیفیت امروز",
          detail: `از ${faNumber(data.quality.activeCount)} محصول فعال`,
          href: "/admin/quality"
        });
      }
      if (data.quality.low.length > 0) {
        alerts.push({
          key: "quality_low",
          count: data.quality.low.length,
          title: "کنترل‌های کیفیت پایین امروز",
          detail: "میانگین ۲ یا کمتر یا امتیاز ۱ در یکی از معیارها.",
          href: "/admin/quality"
        });
      }
    }
    if (can("inventory.view")) {
      if (data.lowStock.length > 0) {
        alerts.push({
          key: "low_stock",
          count: data.lowStock.length,
          title: "محصول‌های کم‌موجود یا نزدیک به تمام‌شدن",
          detail: "موجودی باقی‌ماندهٔ امروز ۵ عدد یا کمتر است.",
          href: "/admin/inventory"
        });
      }
      if (data.inventory && data.inventory.waitPending > 0) {
        alerts.push({
          key: "waitlist",
          count: data.inventory.waitPending,
          title: "درخواست‌های «خبرم کن» امروز",
          detail: `از ${faNumber(data.inventory.waitTotal)} درخواست امروز`,
          href: "/admin/inventory"
        });
      }
    }
    if (can("subscriptions.view") && data.subscriptions && data.subscriptions.draftsToday > 0) {
      alerts.push({
        key: "subscription_drafts",
        count: data.subscriptions.draftsToday,
        title: "پیش‌نویس‌های تأییدنشدهٔ اشتراک امروز",
        detail: "مشتری هنوز سفارش امروز اشتراک را تأیید یا رد نکرده است.",
        href: "/admin/subscriptions"
      });
    }
    if (can("cash_drawer.view") && data.cash && data.kpis.ordersYesterday > 0 && !data.cash.yesterdayClosed) {
      alerts.push({
        key: "cash_yesterday",
        count: 1,
        title: "حساب صندوق روز گذشته بسته نشده است",
        detail: "صندوق دیروز هنوز بسته نشده؛ پایان روز را ثبت کنید.",
        href: "/admin/cash-drawer"
      });
    }
    if (can("reviews.view") && data.content && data.content.reviewsPending > 0) {
      alerts.push({
        key: "reviews_pending",
        count: data.content.reviewsPending,
        title: "نظرهای محصولات در انتظار بررسی",
        detail: "نظرهای ثبت‌شده منتظر تأیید یا پاسخ هستند.",
        href: "/admin/reviews"
      });
    }
    if (can("testimonials.view") && data.content && data.content.testimonialsPending > 0) {
      alerts.push({
        key: "testimonials_pending",
        count: data.content.testimonialsPending,
        title: "بازخوردهای مشتریان در انتظار تأیید",
        detail: "بازخوردهای تازه منتظر تأیید یا رد هستند.",
        href: "/admin/testimonials"
      });
    }
    if (can("delivery_blackouts.view") && data.blackouts && data.blackouts.count > 0) {
      alerts.push({
        key: "blackouts_today",
        count: data.blackouts.count,
        title: "امروز برای بعضی روش‌های تحویل بسته است",
        detail: data.blackouts.wholeDay > 0
          ? `${faNumber(data.blackouts.wholeDay)} مورد کل روز بسته است.`
          : "بعضی بازه‌ها یا روش‌ها بسته است.",
        href: "/admin/delivery-blackouts"
      });
    }
  }

  const kpis = data?.kpis;
  const kpiCards: KpiCard[] = kpis
    ? [
        {
          label: "فروش امروز",
          value: formatToman(kpis.salesToday),
          href: can("reports.view") ? "/admin/reports" : undefined,
          compare: comparisonLine(kpis.comparisons.sales),
          sub: `کل دیروز: ${formatToman(kpis.salesYesterday)}`
        },
        {
          label: "سفارش‌های امروز",
          value: faNumber(kpis.ordersToday),
          href: can("orders.view") ? "/admin/orders" : undefined,
          compare: comparisonLine(kpis.comparisons.orders),
          sub: `کل دیروز: ${faNumber(kpis.ordersYesterday)}`
        },
        {
          label: "میانگین ارزش سفارش",
          value: kpis.ordersToday > 0 ? formatToman(kpis.avgToday) : "—",
          href: can("reports.view") ? "/admin/reports" : undefined,
          change: kpis.ordersToday > 0 ? changePercent(kpis.avgToday, kpis.avgYesterday) : null,
          sub: `دیروز: ${kpis.ordersYesterday > 0 ? formatToman(kpis.avgYesterday) : "—"}`
        },
        {
          label: "سفارش‌های در انتظار",
          value: faNumber(kpis.pending),
          href: can("orders.view") ? "/admin/orders" : undefined,
          compare: comparisonLine(kpis.comparisons.pending),
          sub: "جدید تا آمادهٔ تحویل"
        },
        {
          label: "تحویل‌شدهٔ امروز",
          value: faNumber(kpis.deliveredToday),
          href: can("orders.view") ? "/admin/orders?status=delivered" : undefined,
          change: null,
          sub: `لغوشده امروز: ${faNumber(kpis.cancelledToday)}`
        },
        {
          label: "مشتریان جدید امروز",
          value: faNumber(kpis.newCustomers),
          href: can("customers.view") ? "/admin/customers" : undefined,
          compare: comparisonLine(kpis.comparisons.newCustomers),
          sub: `امروز ${formatJalali(new Date(), true)}`
        }
      ]
    : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">پنل مدیریت نان تارت</p>
          <h1 className="mt-1 text-2xl font-extrabold">داشبورد مدیریت</h1>
          <p className="mt-1 text-sm leading-6 text-tart-muted">
            خلاصهٔ امروز و ۳۰ روز اخیر · امروز {formatJalali(new Date(), true)} · {roleLabel} · {admin.full_name}
          </p>
        </div>
        {headerActions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {headerActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className={
                  action.primary
                    ? "rounded-full bg-tart-red px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
                    : "rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                }
              >
                {action.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      {quickActions.length > 0 && (
        <nav
          aria-label="اقدام سریع"
          className="rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <span className="col-span-2 px-1 text-[11px] font-bold text-tart-muted sm:col-span-1 sm:inline">اقدام سریع</span>
            {quickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex min-h-12 min-w-0 items-center gap-2 rounded-2xl border border-tart-red/15 bg-tart-cream px-3 py-2 text-right text-xs font-bold leading-5 text-tart-charcoal transition hover:border-tart-red/45 hover:bg-tart-red/5 hover:text-tart-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40 sm:shrink-0 sm:rounded-full sm:px-4 sm:whitespace-nowrap"
              >
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tart-red/10 text-tart-red-dark">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    {action.icon === "phone" && (
                      <path d="M6.4 3h3.1l1.9 4.8-2.2 1.5a10.4 10.4 0 0 0 5.5 5.5l1.5-2.2L21 14.5v3.1A2.4 2.4 0 0 1 18.5 20C10.5 19.5 5 14 4.5 5.9A2.4 2.4 0 0 1 6.4 3Z" />
                    )}
                    {action.icon === "receipt" && (
                      <>
                        <rect x="3" y="5" width="18" height="14" rx="2.5" />
                        <path d="M3 9.5h18" />
                        <path d="m8.5 14.5 1.9 1.9 3.6-3.8" />
                      </>
                    )}
                    {action.icon === "cash" && (
                      <>
                        <rect x="3" y="6" width="18" height="13" rx="2.5" />
                        <path d="M3 10.5h18" />
                        <path d="M15.5 15h2" />
                        <path d="M6.5 15h2" />
                      </>
                    )}
                    {action.icon === "quality" && (
                      <>
                        <rect x="5" y="4" width="14" height="16" rx="2.5" />
                        <path d="M9.5 4.5h5" />
                        <path d="m9 12.5 1.8 1.8 3.4-3.8" />
                        <path d="M9 17h6" />
                      </>
                    )}
                  </svg>
                </span>
                <span className="min-w-0">{action.label}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}

      {searchParams?.denied === "1" && (
        <p role="alert" className="rounded-2xl border border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          به بخشی که باز کردید دسترسی ندارید؛ مجوزهای دقیق حساب شما را مدیر ارشد تنظیم می‌کند.
        </p>
      )}

      {!configured && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {missingConfigMessage()}
        </p>
      )}
      {loadError && (
        <p role="alert" className="rounded-2xl border border-tart-red/25 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      )}

      {data && data.errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          <p className="font-bold">بعضی بخش‌های داشبورد بارگذاری نشد:</p>
          <ul className="mt-1 list-inside list-disc text-xs leading-6">
            {data.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {data && can("orders.view") && (
        <section aria-labelledby="daily-flow-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 id="daily-flow-title" className="text-base font-extrabold">مسیر امروز</h2>
          <p className="mt-0.5 text-[11px] text-tart-muted">سه کاری که هر روز به این ترتیب خوب است انجام شود.</p>
          <ol className="mt-3 grid gap-2 sm:grid-cols-3">
            <li>
              <Link href="/admin/alerts" className="block rounded-xl bg-tart-cream p-3 transition hover:bg-tart-red/5">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-tart-red text-[11px] font-bold text-white">۱</span>
                <p className="mt-2 text-xs font-bold">هشدارهای امروز را ببینید</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-nums text-[11px] text-tart-muted">{faNumber(alerts.length)} مورد در انتظار</span>
                  <span className="text-[11px] font-bold text-tart-red-dark">رفتن ←</span>
                </div>
              </Link>
            </li>
            <li>
              <Link href="/admin/orders?status=new" className="block rounded-xl bg-tart-cream p-3 transition hover:bg-tart-red/5">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-tart-red text-[11px] font-bold text-white">۲</span>
                <p className="mt-2 text-xs font-bold">سفارش‌های جدید را تأیید کنید</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-nums text-[11px] text-tart-muted">{faNumber(kpis?.newOrders ?? 0)} سفارش جدید</span>
                  <span className="text-[11px] font-bold text-tart-red-dark">رفتن ←</span>
                </div>
              </Link>
            </li>
            {can("cash_drawer.view") && (
              <li>
                <Link href="/admin/cash-drawer" className="block rounded-xl bg-tart-cream p-3 transition hover:bg-tart-red/5">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-tart-red text-[11px] font-bold text-white">۳</span>
                  <p className="mt-2 text-xs font-bold">صندوق دیروز را ببندید</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold ${data.cash?.yesterdayClosed ? "text-tart-green" : "text-tart-red-dark"}`}>
                      {data.cash?.yesterdayClosed || (kpis?.ordersYesterday ?? 0) === 0 ? "انجام شد" : "بسته نشده"}
                    </span>
                    <span className="text-[11px] font-bold text-tart-red-dark">رفتن ←</span>
                  </div>
                </Link>
              </li>
            )}
          </ol>
        </section>
      )}

      {kpiCards.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {kpiCards.map((card) => {
            const body = (
              <>
                <span className="text-xs font-semibold text-tart-muted">{card.label}</span>
                <b className="mt-1 block font-nums text-2xl font-extrabold text-tart-red">{card.value}</b>
                {card.compare && (
                  <span
                    className={`mt-1 block text-[11px] font-bold ${
                      card.compare.tone === "up"
                        ? "text-tart-green"
                        : card.compare.tone === "down"
                          ? "text-tart-red"
                          : "font-semibold text-tart-muted"
                    }`}
                  >
                    {card.compare.text}
                  </span>
                )}
                {card.change ? (
                  <span className={`mt-1 block text-[11px] font-bold ${card.change.up ? "text-tart-green" : "text-tart-red"}`}>
                    {card.change.text}
                  </span>
                ) : card.sub ? (
                  <span className={`block text-[11px] text-tart-muted ${card.compare ? "mt-0.5" : "mt-1"}`}>{card.sub}</span>
                ) : null}
              </>
            );
            return card.href ? (
              <Link
                key={card.label}
                href={card.href}
                className="block rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:border-tart-red/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40"
              >
                {body}
              </Link>
            ) : (
              <div key={card.label} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                {body}
              </div>
            );
          })}
        </div>
      )}

      {data && (
        <SectionCard title="نیاز به توجه" hint="کارهایی که امروز منتظر اقدام شما هستند.">
          {alerts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tart-green/40 bg-tart-green/8 px-4 py-3 text-sm leading-7 text-tart-green">
              همه‌چیز مرتب است؛ کاری در انتظار شما نیست.
            </p>
          ) : (
            <ul className="space-y-2">
              {alerts.map((alert) => (
                <li key={alert.key}>
                  <Link href={alert.href} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tart-cream px-3 py-2.5 transition hover:bg-tart-red/5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-tart-red/10 text-xs font-bold text-tart-red-dark">!</span>
                      <div className="min-w-0">
                        <strong className="block text-xs">{alert.title}</strong>
                        <p className="mt-0.5 text-[11px] leading-5 text-tart-muted">{alert.detail}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-tart-red px-2.5 py-0.5 text-[10px] font-bold text-white">{faNumber(alert.count)}</span>
                      <span className="text-[11px] font-bold text-tart-red-dark">رفتن ←</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {data && (
        <section aria-labelledby="today-overview-title" className="space-y-3">
          <div>
            <h2 id="today-overview-title" className="text-lg font-extrabold">امروز در یک نگاه</h2>
            <p className="mt-0.5 text-xs text-tart-muted">سفارش‌ها، پخت، کیفیت، صندوق، ضایعات، آرد، اشتراک و ظرفیت تحویل امروز.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.bakeBoard && (
              <SectionCard
                title="تختهٔ پخت امروز"
                hint="سفارش‌های در جریان پخت به تفکیک بازهٔ تحویل"
                href="/admin/bake-board"
              >
                <p className="font-nums text-2xl font-extrabold text-tart-red-dark">
                  {faNumber(data.bakeBoard.total)} <span className="text-xs font-bold text-tart-muted">سفارش</span>
                </p>
                {data.bakeBoard.total === 0 ? (
                  <p className="mt-2 text-[11px] leading-6 text-tart-muted">سفارشی در تختهٔ پخت امروز نیست.</p>
                ) : (
                  <>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {data.bakeBoard.statuses.filter((entry) => entry.count > 0).map((entry) => (
                        <span key={entry.status} className="rounded-full bg-tart-cream px-2.5 py-1 text-[10px] font-bold">
                          {entry.label}: {faNumber(entry.count)}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {data.bakeBoard.slots.map((slot) => (
                        <MiniStat key={slot.label} label={slot.label} value={faNumber(slot.count)} />
                      ))}
                    </div>
                  </>
                )}
              </SectionCard>
            )}

            {data.quality && (
              <SectionCard title="کنترل کیفیت امروز" hint="میانگین امتیاز و کنترل‌های جامانده" href="/admin/quality">
                <div className="flex items-baseline gap-2">
                  <p className="font-nums text-2xl font-extrabold text-tart-red-dark">{faAverage(data.quality.averageScore)}</p>
                  <span className="text-xs font-bold text-tart-muted">از ۵ · {faNumber(data.quality.count)} کنترل</span>
                </div>
                {data.quality.missing.length > 0 ? (
                  <div className="mt-2">
                    <p className="text-[11px] font-bold text-tart-red-dark">
                      {faNumber(data.quality.missing.length)} محصول هنوز کنترل امروز را ندارد:
                    </p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {data.quality.missing.map((product) => (
                        <li key={product.id} className="rounded-full bg-tart-red/8 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark">
                          {product.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] leading-6 text-tart-green">کنترل کیفیت همهٔ نان‌های فعال امروز ثبت شده است.</p>
                )}
                {data.quality.low.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {data.quality.low.map((entry) => (
                      <li key={entry.productId} className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                        {entry.name}: {faAverage(entry.average)}
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            )}

            {data.cash && (
              <SectionCard title="صندوق روز امروز" hint="نقد، کارت‌به‌کارت و پرداخت آنلاین" href="/admin/cash-drawer">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${data.cash.closed ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
                    {data.cash.closed ? "بسته شد" : "هنوز باز است"}
                  </span>
                  {data.cash.closed && data.cash.difference !== null && (
                    <span className={`font-nums text-[11px] font-bold ${data.cash.difference === 0 ? "text-tart-green" : "text-tart-red"}`}>
                      اختلاف: {formatToman(data.cash.difference)}
                    </span>
                  )}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <MiniStat
                    label="نقد دریافت‌شده"
                    value={`${Number(data.cash.summary.cashReceived).toLocaleString("fa-IR")} از ${Number(data.cash.summary.cashOnDelivery).toLocaleString("fa-IR")}`}
                  />
                  <MiniStat label="کارت‌به‌کارت در انتظار" value={formatToman(data.cash.summary.cardPending)} tone={data.cash.summary.cardPending > 0 ? "red" : "default"} />
                  <MiniStat label="پرداخت آنلاین" value={formatToman(data.cash.summary.onlinePaid)} />
                </div>
              </SectionCard>
            )}

            {data.subscriptions && (
              <SectionCard title="اشتراک نان" hint="اشتراک‌های فعال و پیش‌نویس‌های امروز" href="/admin/subscriptions">
                <div className="grid grid-cols-3 gap-2">
                  <MiniStat label="فعال" value={faNumber(data.subscriptions.active)} tone="green" />
                  <MiniStat label="متوقف" value={faNumber(data.subscriptions.paused)} />
                  <MiniStat label="پیش‌نویس امروز" value={faNumber(data.subscriptions.draftsToday)} tone={data.subscriptions.draftsToday > 0 ? "red" : "default"} />
                </div>
              </SectionCard>
            )}

            {data.capacity && (
              <SectionCard title="ظرفیت تحویل امروز" hint="رزرو سفارش‌ها در برابر ظرفیت بازه‌ها" href="/admin/delivery-capacity">
                {data.capacity.configured === 0 ? (
                  <p className="text-[11px] leading-6 text-tart-muted">ظرفیت تحویل امروز هنوز تنظیم نشده است.</p>
                ) : (
                  <>
                    <p className="font-nums text-2xl font-extrabold">
                      {faNumber(data.capacity.reserved)} <span className="text-xs font-bold text-tart-muted">از {faNumber(data.capacity.totalCapacity)} ظرفیت</span>
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <MiniStat
                        label="باقی‌مانده"
                        value={faNumber(data.capacity.remaining)}
                        tone={data.capacity.remaining === 0 ? "red" : "green"}
                      />
                      <MiniStat label="بازه‌های تنظیم‌شده" value={`${faNumber(data.capacity.configured)} از ۶`} />
                    </div>
                  </>
                )}
              </SectionCard>
            )}

            {data.blackouts && (
              <SectionCard title="روزهای بدون تحویل" hint="وضعیت تحویل امروز" href="/admin/delivery-blackouts">
                {data.blackouts.count === 0 ? (
                  <p className="text-[11px] leading-6 text-tart-green">امروز همهٔ روش‌های تحویل باز است.</p>
                ) : (
                  <>
                    <p className="font-nums text-2xl font-extrabold text-tart-red-dark">{faNumber(data.blackouts.count)}</p>
                    <p className="mt-1 text-[11px] leading-6 text-tart-muted">
                      مورد بسته‌شده برای امروز{data.blackouts.wholeDay > 0 ? ` · ${faNumber(data.blackouts.wholeDay)} مورد کل روز` : ""}
                    </p>
                  </>
                )}
              </SectionCard>
            )}

            {data.waste && (
              <SectionCard title="ضایعات امروز" hint="تعداد و برآورد تومانی ضایعات" href="/admin/waste">
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="تعداد ضایعات" value={faNumber(data.waste.totalPieces)} tone={data.waste.totalPieces > 0 ? "red" : "default"} />
                  <MiniStat label="برآورد تومانی" value={formatToman(data.waste.totalValue)} />
                </div>
                <p className="mt-2 text-[11px] text-tart-muted">{faNumber(data.waste.entries)} ردیف ثبت‌شده امروز</p>
              </SectionCard>
            )}

            {data.flour && (
              <SectionCard title="دفتر تحویل آرد امروز" hint="کیسه‌ها و وزن آرد تحویلی" href="/admin/flour">
                <div className="grid grid-cols-2 gap-2">
                  <MiniStat label="تعداد کیسه‌ها" value={faNumber(data.flour.totalSacks)} />
                  <MiniStat label="وزن کل" value={`${Number(data.flour.totalWeight).toLocaleString("fa-IR")} کیلوگرم`} />
                </div>
                <p className="mt-2 text-[11px] text-tart-muted">{faNumber(data.flour.deliveries)} تحویل ثبت‌شده امروز</p>
              </SectionCard>
            )}

            {data.inventory && (
              <SectionCard title="درخواست‌های «خبرم کن» امروز" hint="مشتری‌های منتظر موجودشدن نان" href="/admin/inventory">
                <p className="font-nums text-2xl font-extrabold text-tart-red-dark">
                  {faNumber(data.inventory.waitPending)} <span className="text-xs font-bold text-tart-muted">در انتظار از {faNumber(data.inventory.waitTotal)}</span>
                </p>
                <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                  {can("inventory.view") && data.lowStock.length > 0
                    ? `${faNumber(data.lowStock.length)} محصول امروز کم‌موجود است.`
                    : "درخواست‌های اطلاع‌رسانی‌شده از در انتظار جدا شمرده می‌شوند."}
                </p>
              </SectionCard>
            )}

            {data.discounts && (
              <SectionCard title="تخفیف‌ها" hint="کدهای فعال و استفادهٔ امروز" href="/admin/discounts">
                <div className="grid grid-cols-3 gap-2">
                  <MiniStat label="کدهای فعال" value={faNumber(data.discounts.activeCodes)} tone="green" />
                  <MiniStat label="استفاده امروز" value={faNumber(data.discounts.usedToday)} />
                  <MiniStat label="تخفیف امروز" value={formatToman(data.discounts.discountToday)} tone={data.discounts.discountToday > 0 ? "red" : "default"} />
                </div>
              </SectionCard>
            )}

            {data.customers && (
              <SectionCard title="مشتریان" hint="کل مشتریان، ویژه و مسدود" href="/admin/customers">
                <div className="grid grid-cols-3 gap-2">
                  <MiniStat label="کل مشتریان" value={faNumber(data.customers.total)} />
                  <MiniStat label="ویژه" value={faNumber(data.customers.vip)} />
                  <MiniStat label="مسدود" value={faNumber(data.customers.blocked)} tone={data.customers.blocked > 0 ? "red" : "default"} />
                </div>
              </SectionCard>
            )}

            <SectionCard title="سفارش‌های امروز" hint="وضعیت سفارش و پرداخت امروز" href="/admin/orders">
              {data.todayStatuses.length === 0 ? (
                <p className="text-[11px] leading-6 text-tart-muted">امروز سفارشی ثبت نشده است.</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {data.todayStatuses.map((entry) => (
                    <li key={entry.status}>
                      <Link
                        href={`/admin/orders?status=${encodeURIComponent(entry.status)}`}
                        className="relative z-10 inline-flex items-center gap-1 rounded-full bg-tart-cream px-2.5 py-1 text-[10px] font-bold transition hover:bg-tart-red/8 hover:text-tart-red-dark"
                      >
                        {entry.label}
                        <span className="font-nums">{faNumber(entry.count)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <MiniStat label="پرداخت‌شده" value={faNumber(data.paymentToday.paid)} tone="green" />
                <MiniStat label="در انتظار پرداخت" value={faNumber(data.paymentToday.pending)} tone={data.paymentToday.pending > 0 ? "red" : "default"} />
                <MiniStat label="سایر" value={faNumber(data.paymentToday.other)} />
              </div>
            </SectionCard>
          </div>
        </section>
      )}

      {data && <SalesChart data={data.chart} target={data.chartTarget} />}

      {data && (
        <div className={can("inventory.view") ? "grid gap-6 lg:grid-cols-2" : "grid gap-6"}>
          <SectionCard
            title="سفارش‌های اخیر"
            hint="آخرین ۱۰ سفارش ثبت‌شده"
            href="/admin/orders"
            linkLabel="همه ←"
          >
            {data.recentOrders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-5 text-center text-sm text-tart-muted">سفارشی ثبت نشده است.</p>
            ) : (
              <ul className="divide-y divide-tart-charcoal/6 text-sm">
                {data.recentOrders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <Link href={`/admin/orders/${order.id}`} dir="ltr" className="relative z-10 font-latin text-xs font-bold text-tart-red-dark">
                      {order.order_number}
                    </Link>
                    <span className="text-xs">{order.customer_name}</span>
                    <span dir="ltr" className="font-nums text-xs text-tart-muted">{order.customer_phone}</span>
                    <span className="rounded-full bg-tart-red/8 px-2.5 py-0.5 text-[10px] font-bold text-tart-red-dark">
                      {statusLabels[order.status] ?? order.status}
                    </span>
                    <span className="rounded-full bg-tart-cream px-2.5 py-0.5 text-[10px] font-bold text-tart-muted">
                      {paymentLabels[order.payment_status] ?? order.payment_status}
                    </span>
                    <span className="font-nums text-xs">{formatToman(order.total)}</span>
                    <span className="font-nums text-[10px] text-tart-muted">{formatJalali(order.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {can("inventory.view") && (
            <SectionCard
              title="هشدار موجودی کم"
              hint="محصول‌های فعال با موجودی ۵ یا کمتر"
              href="/admin/inventory"
              linkLabel="مدیریت موجودی ←"
            >
              {data.lowStock.length === 0 ? (
                <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-5 text-center text-sm text-tart-muted">
                  موجودی همهٔ محصولات کافی است (سقف روزانه یا نامحدود).
                </p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {data.lowStock.map((product) => (
                    <li key={product.id} className="flex items-center justify-between gap-2 rounded-xl bg-tart-cream px-3 py-2.5">
                      <Link href={`/admin/products/${product.id}`} className="relative z-10 text-xs font-bold">{product.name}</Link>
                      <span className={`font-nums text-xs font-bold ${product.remaining <= 2 ? "text-tart-red" : "text-tart-brown"}`}>
                        {product.remaining > 0
                          ? `${faNumber(product.remaining)} باقی‌مانده از ${faNumber(product.dailyStock)}`
                          : "ناموجود امروز"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          )}
        </div>
      )}

      {visibleQuickLinks.length > 0 && (
        <SectionCard title="دسترسی سریع" hint="بخش‌هایی از پنل که به آن‌ها دسترسی دارید.">
          <div className="flex flex-wrap gap-2">
            {visibleQuickLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-full border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
