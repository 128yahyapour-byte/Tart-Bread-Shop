import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { tehranToday } from "@/lib/admin/tehran";
import { notifyOrderStatus } from "@/lib/notifications";
import { sendDeliveredReviewReminder } from "@/lib/review-reminder";

export const dynamic = "force-dynamic";

/** تحویل سفارش حضوری آنلاین یا تلفنی از پیشخوان؛ همان مسیر وضعیت و پیامک معمول */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, source, delivery_method, delivery_date, customer_name, customer_phone, customer_email, delivered_at")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.delivery_method !== "pickup" || order.source === "pos") {
    return NextResponse.json({ ok: false, message: "این سفارش تحویل حضوری مشتری نیست." }, { status: 404 });
  }
  if (!["confirmed", "ready"].includes(String(order.status))) {
    return NextResponse.json({ ok: false, message: "این سفارش در وضعیت قابل تحویل نیست؛ صفحه را تازه کنید." }, { status: 409 });
  }
  if (order.delivery_date && String(order.delivery_date) > tehranToday()) {
    return NextResponse.json({ ok: false, message: "روز تحویل این سفارش هنوز نرسیده است." }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("orders")
    .update({ status: "delivered", delivered_at: order.delivered_at ?? now })
    .eq("id", order.id);
  if (error) return NextResponse.json({ ok: false, message: "ثبت تحویل حضوری انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });

  await supabase.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.status,
    to_status: "delivered",
    changed_by: guard.admin.id,
    note: "تحویل حضوری به مشتری در پیشخوان"
  });
  await logAdminAction(guard.admin.id, "complete_pickup_order", "order", order.id, { status: order.status }, { status: "delivered" }, requestMeta(request));
  const notifications = await notifyOrderStatus(order.id, "delivered", order.order_number, order.customer_phone, order.customer_email, order.customer_name).catch(() => null);
  try {
    await sendDeliveredReviewReminder(order.id);
  } catch {
    /* یادآوری نظرخواهی اختیاری است. */
  }
  return NextResponse.json({
    ok: true,
    message: `سفارش «${order.order_number}» تحویل‌شده ثبت شد.${notifications?.smsSent ? "" : " پیامک ارسال نشد یا تنظیم نشده است."}`
  });
}
