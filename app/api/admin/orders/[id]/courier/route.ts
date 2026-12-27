import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * سپردن سفارش پیک به یک پیک موتوری (یا برداشتن آن).
 * پیک فقط سفارش‌هایی را در /courier می‌بیند که delivery_person_id آن‌ها خودش باشد.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant", "orders.status");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const courierId = typeof body?.courierId === "string" && body.courierId.trim() ? body.courierId.trim() : null;

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, delivery_method, delivery_person_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (order.delivery_method !== "courier") {
    return NextResponse.json({ ok: false, message: "این سفارش تحویل حضوری است و پیک ندارد." }, { status: 409 });
  }
  if (["cancelled", "returned", "delivered"].includes(order.status)) {
    return NextResponse.json({ ok: false, message: "این سفارش بسته شده است و ارجاع پیک نمی‌گیرد." }, { status: 409 });
  }

  let courierName: string | null = null;
  if (courierId) {
    const { data: courier } = await supabase
      .from("delivery_persons")
      .select("id, full_name, is_active")
      .eq("id", courierId)
      .maybeSingle();
    if (!courier) return NextResponse.json({ ok: false, message: "پیک انتخاب‌شده پیدا نشد." }, { status: 404 });
    if (courier.is_active === false) {
      return NextResponse.json({ ok: false, message: "این پیک غیرفعال است؛ پیک دیگری انتخاب کنید." }, { status: 409 });
    }
    courierName = String(courier.full_name ?? "");
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = {
    delivery_person_id: courierId,
    courier_assigned_at: courierId ? now : null,
    courier_picked_at: null
  };
  const { error } = await supabase.from("orders").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ثبت ارجاع پیک ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    courierId ? "assign_order_courier" : "unassign_order_courier",
    "order",
    params.id,
    { delivery_person_id: order.delivery_person_id ?? null },
    { delivery_person_id: courierId, courier_name: courierName },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: courierId
      ? `سفارش «${order.order_number}» به پیک «${courierName}» سپرده شد.`
      : `ارجاع پیک از سفارش «${order.order_number}» برداشته شد.`
  });
}
