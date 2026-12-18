import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday, tehranDateNDaysAgo, dayStartISO, dayEndISO, sumByDay, dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import SalesChart from "@/components/admin/SalesChart";

export const dynamic = "force-dynamic";
export const metadata = { title: "داشبورد | پنل مدیریت نان تارت" };

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

function changePercent(today: number, yesterday: number): { text: string; up: boolean } | null {
  if (yesterday === 0 && today === 0) return null;
  if (yesterday === 0) return { text: "از صفر شروع شد", up: true };
  const change = Math.round(((today - yesterday) / yesterday) * 100);
  return { text: `${change >= 0 ? "▲" : "▼"} ${faNumber(Math.abs(change))}٪ نسبت به دیروز`, up: change >= 0 };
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
  const yesterday = tehranDateNDaysAgo(1);
  const todayStart = dayStartISO(today);
  const yesterdayStart = dayStartISO(yesterday);
  const yesterdayEnd = dayEndISO(yesterday);
  const monthStart = dayStartISO(tehranDateNDaysAgo(29));

  let kpis = { salesToday: 0, salesYesterday: 0, ordersToday: 0, ordersYesterday: 0, pending: 0, newCustomers: 0 };
  let chartData: { label: string; value: number }[] = [];
  let recentOrders: any[] = [];
  let lowStock: any[] = [];
  let dbError: string | null = null;
  // محصول‌های فعالی که هنوز کنترل کیفیت امروز را ندارند؛ null یعنی داده در دسترس نیست.
  let missingQuality: { id: string; name: string }[] | null = null;
  let activeProductCount = 0;

  if (supabase) {
    const [todayOrders, yesterdayOrders, pending, newCustomers, monthOrders, recent, stockProducts] =
      await Promise.all([
        supabase.from("orders").select("total, created_at").gte("created_at", todayStart).neq("status", "cancelled"),
        supabase.from("orders").select("total, created_at").gte("created_at", yesterdayStart).lte("created_at", yesterdayEnd).neq("status", "cancelled"),
        supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["new", "confirmed", "baking", "ready"]),
        supabase.from("customers").select("id", { count: "exact", head: true }).gte("registered_at", todayStart),
        supabase.from("orders").select("total, created_at").gte("created_at", monthStart).neq("status", "cancelled"),
        supabase.from("orders").select("id, order_number, customer_name, customer_phone, total, status, created_at").order("created_at", { ascending: false }).limit(10),
        supabase.from("products").select("id, name, slug, daily_stock, daily_stock_used, daily_stock_date, is_available_today").eq("is_active", true).gt("daily_stock", 0)
      ]);

    if (todayOrders.error || monthOrders.error) dbError = todayOrders.error?.message ?? monthOrders.error?.message ?? null;

    kpis = {
      salesToday: (todayOrders.data ?? []).reduce((sum, o) => sum + o.total, 0),
      salesYesterday: (yesterdayOrders.data ?? []).reduce((sum, o) => sum + o.total, 0),
      ordersToday: (todayOrders.data ?? []).length,
      ordersYesterday: (yesterdayOrders.data ?? []).length,
      pending: pending.count ?? 0,
      newCustomers: newCustomers.count ?? 0
    };

    const days = Array.from({ length: 30 }, (_, i) => tehranDateNDaysAgo(29 - i));
    const sums = sumByDay(monthOrders.data ?? [], days);
    chartData = days.map((day) => {
      const [jy, jm, jd] = day.split("-").map(Number);
      return { label: formatJalali(`${jy}-${String(jm).padStart(2, "0")}-${String(jd).padStart(2, "0")}`).slice(5), value: sums.get(day) ?? 0 };
    });

    recentOrders = recent.data ?? [];
    lowStock = (stockProducts.data ?? []).filter(
      (product: any) => dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product)) <= 5
    );

    if (admin.role !== "accountant") {
      const [{ data: activeProducts, error: activeProductsError }, { data: qualityToday, error: qualityTodayError }] = await Promise.all([
        supabase.from("products").select("id, name").eq("is_active", true).order("name"),
        supabase.from("bread_quality_checks").select("product_id").eq("check_date", today)
      ]);
      if (!activeProductsError && !qualityTodayError) {
        const checked = new Set((qualityToday ?? []).map((row: any) => row.product_id));
        const products = (activeProducts ?? []) as { id: string; name: string }[];
        activeProductCount = products.length;
        missingQuality = products.filter((product) => !checked.has(product.id));
      }
    }
  }

  const salesChange = changePercent(kpis.salesToday, kpis.salesYesterday);
  const ordersChange = changePercent(kpis.ordersToday, kpis.ordersYesterday);

  const cards = [
    {
      label: "فروش امروز",
      value: formatToman(kpis.salesToday),
      change: salesChange,
      sub: `دیروز: ${formatToman(kpis.salesYesterday)}`
    },
    {
      label: "سفارش‌های امروز",
      value: faNumber(kpis.ordersToday),
      change: ordersChange,
      sub: `دیروز: ${faNumber(kpis.ordersYesterday)}`
    },
    {
      label: "سفارش‌های در انتظار",
      value: faNumber(kpis.pending),
      change: null,
      sub: "جدید تا آمادهٔ تحویل"
    },
    {
      label: "مشتریان جدید امروز",
      value: faNumber(kpis.newCustomers),
      change: null,
      sub: `امروز ${formatJalali(new Date(), true)}`
    }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">داشبورد</h1>
        <p className="mt-1 text-sm text-tart-muted">خلاصهٔ امروز و ۳۰ روز اخیر · {admin.full_name}</p>
      </div>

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
      {dbError && (
        <p className="rounded-2xl border border-tart-red/25 bg-tart-red/5 p-4 text-sm text-tart-red-dark">خطای دیتابیس: {dbError}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <span className="text-xs font-semibold text-tart-muted">{card.label}</span>
            <b className="mt-1 block font-nums text-2xl font-extrabold text-tart-red">{card.value}</b>
            {card.change ? (
              <span className={`mt-1 block text-[11px] font-bold ${card.change.up ? "text-tart-green" : "text-tart-red"}`}>
                {card.change.text}
              </span>
            ) : (
              <span className="mt-1 block text-[11px] text-tart-muted">{card.sub}</span>
            )}
          </div>
        ))}
      </div>

      <SalesChart data={chartData} />

      {admin.role !== "accountant" && missingQuality !== null && (
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold">کنترل‌های کیفیت جاماندهٔ امروز</h2>
              {missingQuality.length > 0 && (
                <p className="mt-0.5 text-xs text-tart-muted">
                  {faNumber(missingQuality.length)} نان از {faNumber(activeProductCount)} نان فعال هنوز کنترل کیفیت امروز را ندارد.
                </p>
              )}
            </div>
            <Link href="/admin/quality" className="text-xs font-bold text-tart-red-dark">صفحهٔ کنترل کیفیت ←</Link>
          </div>
          {missingQuality.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-tart-green/40 bg-tart-green/8 px-4 py-2.5 text-sm leading-7 text-tart-green">
              کنترل کیفیت همهٔ نان‌های فعال امروز ثبت شده است.
            </p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {missingQuality.map((product) => (
                <li key={product.id} className="rounded-full bg-tart-red/8 px-3 py-1.5 text-xs font-bold text-tart-red-dark">
                  {product.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-7">
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold">سفارش‌های اخیر</h2>
            <Link href="/admin/orders" className="text-xs font-bold text-tart-red-dark">همه ←</Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-5 text-center text-sm text-tart-muted">سفارشی ثبت نشده است.</p>
          ) : (
            <ul className="divide-y divide-tart-charcoal/6 text-sm">
              {recentOrders.map((order) => (
                <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={`/admin/orders/${order.id}`} dir="ltr" className="font-latin text-xs font-bold text-tart-red-dark">
                    {order.order_number}
                  </Link>
                  <span className="text-xs">{order.customer_name}</span>
                  <span dir="ltr" className="font-nums text-xs text-tart-muted">{order.customer_phone}</span>
                  <span className="rounded-full bg-tart-red/8 px-2.5 py-0.5 text-[10px] font-bold text-tart-red-dark">
                    {statusLabels[order.status] ?? order.status}
                  </span>
                  <span className="font-nums text-xs">{formatToman(order.total)}</span>
                  <span className="font-nums text-[10px] text-tart-muted">{formatJalali(order.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold">هشدار موجودی کم</h2>
            <Link href="/admin/inventory" className="text-xs font-bold text-tart-red-dark">مدیریت موجودی ←</Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-5 text-center text-sm text-tart-muted">
              موجودی همهٔ محصولات کافی است (سقف روزانه یا نامحدود).
            </p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {lowStock.map((product: any) => {
                const used = dailyStockUsedToday(product);
                const remaining = dailyStockRemaining(product.daily_stock, used);
                return (
                  <li key={product.id} className="flex items-center justify-between gap-2 rounded-xl bg-tart-cream px-3 py-2.5">
                    <Link href={`/admin/products/${product.id}`} className="text-xs font-bold">{product.name}</Link>
                    <span className={`font-nums text-xs font-bold ${remaining <= 2 ? "text-tart-red" : "text-tart-brown"}`}>
                      {remaining > 0 ? `${faNumber(remaining)} باقی‌مانده از ${faNumber(product.daily_stock)}` : "ناموجود امروز"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
