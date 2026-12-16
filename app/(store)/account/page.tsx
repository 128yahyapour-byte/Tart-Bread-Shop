import Link from "next/link";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "حساب من | نان تارت کاشمر" };

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

export default async function AccountPage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const [{ data: customer }, { data: orders }] = supabase
    ? await Promise.all([
        supabase.from("customers").select("loyalty_points_balance").eq("id", session!.customer.id).maybeSingle(),
        supabase
          .from("orders")
          .select("id, order_number, status, total, delivery_method, delivery_date, created_at")
          .eq("customer_id", session!.customer.id)
          .order("created_at", { ascending: false })
          .limit(5)
      ])
    : [{ data: null }, { data: [] }];
  const pointsBalance = Number(customer?.loyalty_points_balance ?? 0);
  const recentOrders = orders ?? [];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">خلاصهٔ حساب</h2>
        <ul className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">شمارهٔ موبایل</span>
            <strong dir="ltr" className="font-nums">{session!.customer.phone}</strong>
          </li>
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">ایمیل</span>
            <strong dir="ltr">{session!.customer.email ?? "ثبت نشده"}</strong>
          </li>
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">تأیید شماره</span>
            <strong>{session!.customer.phone_verified ? "تأیید شده ✓" : "تأیید نشده"}</strong>
          </li>
          <li className="rounded-xl bg-tart-cream p-3">
            <span className="block text-xs text-tart-muted">رمز عبور</span>
            <strong>{session!.customer.has_password ? "تنظیم شده ✓" : "تنظیم نشده — از پروفایل بسازید"}</strong>
          </li>
          <li className="rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3">
            <span className="block text-xs text-tart-brown">امتیاز خرید</span>
            <strong className="font-nums text-tart-brown">{faNumber(pointsBalance)} امتیاز</strong>
            <small className="block text-[10px] text-tart-muted">هر امتیاز ۱۰۰ تومان تخفیف در تسویه</small>
          </li>
        </ul>
        <Link href="/account/profile" className="mt-4 inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
          ویرایش پروفایل
        </Link>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">آخرین سفارش‌ها</h2>
          <Link href="/account/orders" className="text-xs font-bold text-tart-red-dark">همهٔ سفارش‌ها ←</Link>
        </div>
        {recentOrders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            هنوز سفارشی ثبت نکرده‌اید؛ سفارش آنلاین به‌زودی فعال می‌شود و در همین‌جا تاریخچه می‌گیرد.
          </p>
        ) : (
          <ul className="divide-y divide-tart-charcoal/6">
            {recentOrders.map((order: any) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <strong dir="ltr" className="font-latin font-nums">{order.order_number}</strong>
                <span className="rounded-full bg-tart-red/8 px-3 py-1 text-xs font-bold text-tart-red-dark">
                  {statusLabels[order.status] ?? order.status}
                </span>
                <span className="font-nums text-tart-muted">{formatJalali(order.created_at, true)}</span>
                <strong className="font-nums">{formatToman(order.total)}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
