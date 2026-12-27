import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { DELIVERY_SLOTS, isDeliveryDate, isDeliveryMethod } from "@/lib/delivery-slots";

export const dynamic = "force-dynamic";

/** ظرفیت پیش‌فرض هر بازه وقتی مدیر هنوز ظرفیت روزانه‌ای تعیین نکرده است (سفارش آزمایشی باز می‌ماند). */
const DEFAULT_SLOT_CAPACITY = 50;

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const date = search.get("date") ?? "";
  const method = search.get("method");
  if (!isDeliveryDate(date) || !isDeliveryMethod(method)) {
    return NextResponse.json({ ok: false, message: "روز یا روش تحویل معتبر نیست." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: configured, error: capacityError } = await supabase
    .from("delivery_slot_capacities")
    .select("delivery_time_slot, capacity")
    .eq("delivery_date", date)
    .eq("delivery_method", method);
  if (capacityError) return NextResponse.json({ ok: false, message: "خواندن ظرفیت بازه‌های تحویل انجام نشد." }, { status: 503 });

  const { data: blackouts, error: blackoutError } = await supabase
    .from("delivery_blackouts")
    .select("closed_slots")
    .eq("delivery_date", date)
    .eq("delivery_method", method);
  if (blackoutError) return NextResponse.json({ ok: false, message: "خواندن محدودیت‌های تحویل انجام نشد." }, { status: 503 });

  const closedSlots = new Set((blackouts ?? []).flatMap((entry) => entry.closed_slots ?? DELIVERY_SLOTS));
  const capacityBySlot = new Map<string, number>((configured ?? []).map((row) => [row.delivery_time_slot, Number(row.capacity)]));
  const occupancy = await Promise.all(DELIVERY_SLOTS.map(async (slot) => {
    const { count, error } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("delivery_date", date)
      .eq("delivery_method", method)
      .eq("delivery_time_slot", slot)
      .not("status", "in", "(cancelled,returned)");
    return { slot, count: count ?? 0, error };
  }));
  if (occupancy.some((entry) => entry.error)) {
    return NextResponse.json({ ok: false, message: "خواندن سفارش‌های ثبت‌شده برای این روز انجام نشد." }, { status: 503 });
  }

  const slots = occupancy.flatMap(({ slot, count }) => {
    const capacity = capacityBySlot.get(slot) ?? DEFAULT_SLOT_CAPACITY;
    const remaining = Math.max(0, capacity - count);
    return remaining > 0 && !closedSlots.has(slot) ? [{ slot, remaining }] : [];
  });

  return NextResponse.json({ ok: true, slots }, { headers: { "Cache-Control": "private, no-store" } });
}
