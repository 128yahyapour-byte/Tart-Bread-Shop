import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCourierSession } from "@/lib/courier-panel";
import { evaluateCourierAvailability } from "@/lib/courier-rules";
import { notifyCourierAssignment } from "@/lib/courier-notify";
import { tehranToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/** برداشتن اتمیک یک سفارش آمادهٔ بدون پیک توسط پیکِ در شیفت و محدودهٔ مجاز */
export async function POST(request: Request) {
  const session = await getCourierSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "نشست پیک معتبر نیست؛ دوباره وارد شوید." }, { status: 401, headers: noStore });
  }
  const body = await request.json().catch(() => null);
  const parsed = z.object({ orderId: z.string().uuid("شناسهٔ سفارش معتبر نیست.") }).safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ سفارش معتبر نیست." }, { status: 400, headers: noStore });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const { data: courier } = await supabase
    .from("delivery_persons")
    .select("id, full_name, phone, is_active, work_days, shift_start, shift_end, zone_ids, max_concurrent")
    .eq("id", session.courier.id)
    .maybeSingle();
  if (!courier || courier.is_active === false) {
    return NextResponse.json({ ok: false, message: "حساب پیک فعال نیست." }, { status: 403, headers: noStore });
  }

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, delivery_method, delivery_person_id, delivery_date, delivery_time_slot, delivery_address, delivery_zone_id")
    .eq("id", parsed.data.orderId)
    .maybeSingle();
  if (!order || order.delivery_method !== "courier") {
    return NextResponse.json({ ok: false, message: "این سفارش برای پیک موتوری نیست." }, { status: 404, headers: noStore });
  }
  if (order.status !== "ready" || order.delivery_person_id) {
    return NextResponse.json(
      { ok: false, message: order.delivery_person_id ? "این سفارش را پیک دیگری برداشته است؛ فهرست تازه شد." : "این سفارش هنوز آمادهٔ برداشتن نیست." },
      { status: 409, headers: noStore }
    );
  }
  if (order.delivery_date && String(order.delivery_date) > tehranToday()) {
    return NextResponse.json({ ok: false, message: "این سفارش برای روز بعد است و هنوز قابل برداشتن نیست." }, { status: 409, headers: noStore });
  }

  const { count: activeLoad } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("delivery_person_id", session.courier.id)
    .eq("delivery_method", "courier")
    .in("status", ["new", "confirmed", "baking", "ready", "out_for_delivery"]);
  const availability = evaluateCourierAvailability(courier, {
    zoneId: order.delivery_zone_id ? String(order.delivery_zone_id) : null,
    activeLoad: activeLoad ?? 0
  });
  if (!availability.eligible) {
    return NextResponse.json({ ok: false, message: availability.reason ?? "امکان برداشتن سفارش در شرایط فعلی نیست." }, { status: 409, headers: noStore });
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("orders")
    .update({ delivery_person_id: session.courier.id, courier_assigned_at: now, courier_picked_at: null })
    .eq("id", order.id)
    .eq("status", "ready")
    .is("delivery_person_id", null)
    .select("id, order_number")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ ok: false, message: "برداشتن سفارش ناموفق بود؛ دوباره تلاش کنید." }, { status: 500, headers: noStore });
  }
  if (!updated) {
    return NextResponse.json({ ok: false, message: "این سفارش را پیک دیگری برداشته یا وضعیتش عوض شده است؛ فهرست تازه شد." }, { status: 409, headers: noStore });
  }

  try {
    await supabase.from("audit_log").insert({
      admin_id: null,
      action: "courier_claim_order",
      entity_type: "order",
      entity_id: order.id,
      old_values: { delivery_person_id: null },
      new_values: { delivery_person_id: session.courier.id, courier_assigned_at: now },
      user_agent: `courier:${session.courier.fullName}`
    });
  } catch {
    /* خطای دفتر حسابرسی مانع برداشتن سفارش نیست. */
  }

  await notifyCourierAssignment(supabase, session.courier.id, {
    orderNumber: String(order.order_number ?? ""),
    slot: order.delivery_time_slot ? String(order.delivery_time_slot) : null,
    address: order.delivery_address ? String(order.delivery_address) : null,
    deliveryDate: order.delivery_date ? String(order.delivery_date) : null
  });

  return NextResponse.json(
    { ok: true, message: `سفارش «${order.order_number}» در فهرست شما قرار گرفت.` },
    { headers: noStore }
  );
}
