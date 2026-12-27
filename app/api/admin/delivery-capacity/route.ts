import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { tehranToday } from "@/lib/admin/tehran";
import { DELIVERY_METHODS, DELIVERY_SLOTS, isDeliveryDate } from "@/lib/delivery-slots";

export const dynamic = "force-dynamic";

const capacitySchema = z.object({
  date: z.string().refine(isDeliveryDate),
  capacities: z.array(z.object({
    method: z.enum(DELIVERY_METHODS),
    slot: z.enum(DELIVERY_SLOTS),
    capacity: z.number().int().min(0).max(10000)
  })).length(DELIVERY_METHODS.length * DELIVERY_SLOTS.length)
});

export async function GET(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isDeliveryDate(date)) return NextResponse.json({ ok: false, message: "روز تحویل معتبر نیست." }, { status: 400 });

  const { data: configured, error: capacityError } = await supabase
    .from("delivery_slot_capacities")
    .select("delivery_method, delivery_time_slot, capacity")
    .eq("delivery_date", date);
  if (capacityError) return NextResponse.json({ ok: false, message: "خواندن ظرفیت‌های تحویل انجام نشد." }, { status: 503 });

  const capacityByKey = new Map<string, number>((configured ?? []).map((row) => [`${row.delivery_method}|${row.delivery_time_slot}`, Number(row.capacity)]));
  const occupancy = await Promise.all(DELIVERY_METHODS.flatMap((method) => DELIVERY_SLOTS.map(async (slot) => {
    const { count, error } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("delivery_date", date)
      .eq("delivery_method", method)
      .eq("delivery_time_slot", slot)
      .not("status", "in", "(cancelled,returned)");
    return { method, slot, count: count ?? 0, error };
  })));
  if (occupancy.some((entry) => entry.error)) {
    return NextResponse.json({ ok: false, message: "خواندن سفارش‌های ثبت‌شده برای این روز انجام نشد." }, { status: 503 });
  }

  const capacities = occupancy.map(({ method, slot, count }) => {
    /* مثل مسیر عمومی تحویل: تا وقتی مدیریت ظرفیتی تعیین نکرده، پیش‌فرض ۵۰ سفارش است */
    const capacity = capacityByKey.get(`${method}|${slot}`) ?? 50;
    return { method, slot, capacity, reserved: count, remaining: Math.max(0, capacity - count) };
  });
  return NextResponse.json({ ok: true, capacities }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = capacitySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, message: "روز یا ظرفیت یکی از بازه‌ها معتبر نیست." }, { status: 400 });
  const { date, capacities } = parsed.data;
  if (date < tehranToday()) return NextResponse.json({ ok: false, message: "ظرفیت روزهای گذشته قابل ویرایش نیست." }, { status: 400 });

  const uniqueKeys = new Set(capacities.map((entry) => `${entry.method}|${entry.slot}`));
  if (uniqueKeys.size !== DELIVERY_METHODS.length * DELIVERY_SLOTS.length) {
    return NextResponse.json({ ok: false, message: "هر شش بازهٔ تحویل باید دقیقاً یک‌بار ارسال شوند." }, { status: 400 });
  }

  const { data: before, error: readError } = await supabase
    .from("delivery_slot_capacities")
    .select("delivery_method, delivery_time_slot, capacity")
    .eq("delivery_date", date);
  if (readError) return NextResponse.json({ ok: false, message: "خواندن ظرفیت‌های قبلی انجام نشد." }, { status: 503 });

  const updatedAt = new Date().toISOString();
  const rows = capacities.map((entry) => ({
    delivery_date: date,
    delivery_method: entry.method,
    delivery_time_slot: entry.slot,
    capacity: entry.capacity,
    updated_by: guard.admin.id,
    updated_at: updatedAt
  }));
  const { error } = await supabase
    .from("delivery_slot_capacities")
    .upsert(rows, { onConflict: "delivery_date,delivery_method,delivery_time_slot" });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ ظرفیت بازه‌های تحویل انجام نشد." }, { status: 503 });

  await logAdminAction(guard.admin.id, "update_delivery_capacity", "delivery_slot_capacity", date, before, rows, requestMeta(request));
  return NextResponse.json({ ok: true, message: "ظرفیت بازه‌های تحویل ذخیره شد." }, { headers: { "Cache-Control": "private, no-store" } });
}
