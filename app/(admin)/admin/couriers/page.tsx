import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import CouriersManager, { type AdminCourier } from "@/components/admin/CouriersManager";
import CourierDispatchBoard from "@/components/admin/CourierDispatchBoard";
import { loadCourierBoardData, type CourierBoardData } from "@/lib/courier-board";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیک‌های موتوری | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminCouriersPage() {
  await requireAdmin("staff", "orders.view");
  const supabase = getSupabaseAdmin();

  let couriers: AdminCourier[] = [];
  let zones: { id: string; name: string }[] = [];
  let board: CourierBoardData | null = null;
  if (supabase) {
    const [couriersRes, zonesRes, boardResult] = await Promise.all([
      supabase
        .from("delivery_persons")
        .select("id, full_name, phone, vehicle, is_active, work_days, shift_start, shift_end, zone_ids, max_concurrent")
        .order("full_name"),
      supabase.from("delivery_zones").select("id, name").order("sort_order"),
      loadCourierBoardData(supabase).catch(() => null)
    ]);
    couriers = ((couriersRes.data ?? []) as any[]).map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      phone: String(row.phone ?? ""),
      vehicle: row.vehicle ? String(row.vehicle) : null,
      isActive: row.is_active !== false,
      workDays: Array.isArray(row.work_days) ? row.work_days.map(Number) : null,
      shiftStart: row.shift_start ? String(row.shift_start).slice(0, 5) : null,
      shiftEnd: row.shift_end ? String(row.shift_end).slice(0, 5) : null,
      zoneIds: Array.isArray(row.zone_ids) ? row.zone_ids.map(String) : [],
      maxConcurrent: Math.max(1, Number(row.max_concurrent) || 3)
    }));
    zones = ((zonesRes.data ?? []) as any[]).map((row) => ({ id: String(row.id), name: String(row.name ?? "") }));
    board = boardResult;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">پیک‌های موتوری</h1>
          <p className="mt-1 text-xs leading-6 text-tart-muted">
            بار کاری امروز پیک‌ها را ببینید، سفارش آماده را به پیک بسپارید و حساب پیک‌ها، شیفت، محدوده و ظرفیتشان را مدیریت کنید.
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

      {board ? (
        <CourierDispatchBoard initialBoard={board} />
      ) : (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          خواندن میز فرمان پیک‌ها انجام نشد؛ حساب‌ها همچنان از بخش پایین قابل مدیریت هستند.
        </p>
      )}

      <CouriersManager couriers={couriers} zones={zones} />
    </div>
  );
}
