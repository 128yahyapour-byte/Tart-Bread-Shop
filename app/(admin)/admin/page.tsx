import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { formatJalali } from "@/lib/jalali";
import { requireAdmin } from "@/lib/auth/admin";
import { formatToman } from "@/lib/money";

export const dynamic = "force-dynamic";

export const metadata = { title: "داشبورد | پنل مدیریت نان تارت" };

export default async function AdminDashboardPage() {
  const admin = await requireAdmin("accountant");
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

      {admin.must_change_password && (
        <p className="rounded-2xl border border-tart-warning/40 bg-tart-warning/10 p-4 text-sm leading-7 text-[#7c4a03]">
          امنیت حساب شما هنوز با رمز پیش‌فرض است؛ به‌زودی در بخش پروفایل، رمز جدید تعیین کنید. (تغییر رمز از صفحهٔ ورود هم امکان‌پذیر است)
        </p>
      )}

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
        <h2 className="text-lg font-extrabold">سشن و امنیت</h2>
        <ul className="mt-3 space-y-2 text-sm leading-8 text-[#3a3a3a]">
          <li>نقش شما: <strong>{admin.role === "super_admin" ? "مدیر ارشد" : admin.role === "admin" ? "مدیر" : admin.role === "staff" ? "کارمند" : "حسابدار"}</strong> — دسترسی‌ها سمت سرور اعمال می‌شود.</li>
          <li>سشن شما ۲ ساعته است و با فعالیت تمدید می‌شود؛ خروج از دکمهٔ بالای صفحه.</li>
          <li>هر اقدام شما در تاریخچهٔ Audit Log ثبت می‌شود.</li>
          <li>مبلغ نمونه برای قالب گزارش: {formatToman(125000)}</li>
        </ul>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">فاز بعدی پنل</h2>
        <p className="mt-2 text-sm leading-8 text-[#3a3a3a]">
          احراز هویت فعال است: ورود مدیر با ایمیل و رمز، قفل بعد از تلاش‌های ناموفق، اجبار تغییر رمز
          اولین ورود و ثبت همهٔ اقدامات. مدیریت کامل محصولات، سفارش‌ها، مشتریان و گزارش‌ها در فازهای
          بعدی نقشهٔ راه فعال می‌شود.
        </p>
      </div>
    </div>
  );
}
