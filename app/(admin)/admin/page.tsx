import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { formatJalali } from "@/lib/jalali";

export const dynamic = "force-dynamic";

export const metadata = { title: "داشبورد | پنل مدیریت نان تارت" };

export default async function AdminDashboardPage() {
  const supabase = getSupabaseAdmin();
  let counts = { products: 0, orders: 0, customers: 0 };

  if (supabase) {
    const [products, orders, customers] = await Promise.all([
      supabase.from("products").select("id", { count: "exact", head: true }),
      supabase.from("orders").select("id", { count: "exact", head: true }),
      supabase.from("customers").select("id", { count: "exact", head: true })
    ]);
    counts = {
      products: products.count ?? 0,
      orders: orders.count ?? 0,
      customers: customers.count ?? 0
    };
  }

  const kpis = [
    { label: "محصولات", value: counts.products },
    { label: "سفارش‌ها", value: counts.orders },
    { label: "مشتریان", value: counts.customers }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">داشبورد</h1>
        <p className="mt-1 text-sm text-tart-muted">امروز {formatJalali(new Date(), true)}</p>
      </div>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {missingConfigMessage()}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <b className="block font-nums text-3xl font-extrabold text-tart-red">{kpi.value.toLocaleString("fa-IR")}</b>
            <span className="text-xs font-semibold text-tart-muted">{kpi.label}</span>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">فاز بعدی پنل</h2>
        <p className="mt-2 text-sm leading-8 text-[#3a3a3a]">
          در این فاز، اسکلت پنل و اتصال پایگاه‌داده آماده است. مدیریت کامل محصولات، سفارش‌ها،
          مشتریان، گزارش‌ها و احراز هویت چندسطحی در فازهای بعدی نقشهٔ راه فعال می‌شود. تغییرات محتوایی
          فعلی سایت از پنل مدیریت استاتیک (<code dir="ltr">admin.html</code> در سایت فعلی) انجام می‌شود.
        </p>
      </div>
    </div>
  );
}
