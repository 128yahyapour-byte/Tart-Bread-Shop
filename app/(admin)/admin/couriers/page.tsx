import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import CouriersManager, { type AdminCourier } from "@/components/admin/CouriersManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیک‌های موتوری | پنل مدیریت نان تارت" };

export default async function AdminCouriersPage() {
  await requireAdmin("accountant", "orders.status");
  const supabase = getSupabaseAdmin();

  let couriers: AdminCourier[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("delivery_persons")
      .select("id, full_name, phone, vehicle, is_active")
      .order("full_name");
    couriers = ((data ?? []) as any[]).map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      phone: String(row.phone ?? ""),
      vehicle: row.vehicle ? String(row.vehicle) : null,
      isActive: row.is_active !== false
    }));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">پیک‌های موتوری</h1>
          <p className="mt-1 text-xs leading-6 text-tart-muted">
            حساب پیک‌ها را اینجا بسازید؛ سپس از صفحهٔ جزئیات هر سفارش پیک را به آن سفارش ارجاع دهید. پیک‌ها فقط با شمارهٔ ثبت‌شدهٔ خود در پنل مستقل
            <span dir="ltr" className="mx-1 font-latin">/courier</span>
            وارد می‌شوند.
          </p>
        </div>
        <Link
          href="/courier"
          target="_blank"
          className="rounded-full border border-tart-charcoal/12 bg-white px-4 py-2 text-xs font-bold text-tart-red-dark transition hover:border-tart-red/40"
        >
          بازکردن پنل پیک ↗
        </Link>
      </div>

      <CouriersManager couriers={couriers} />
    </div>
  );
}
