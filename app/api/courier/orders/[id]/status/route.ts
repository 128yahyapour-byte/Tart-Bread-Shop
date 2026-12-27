import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCourierSession } from "@/lib/courier-panel";
import { notifyOrderStatus } from "@/lib/notifications";
import { sendDeliveredReviewReminder } from "@/lib/review-reminder";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * تغییر وضعیت سفارش توسط پیکِ همان سفارش:
 * - picked: «شروع ارسال» → وضعیت «در مسیر ارسال»
 * - delivered: «تحویل شد» → وضعیت «تحویل‌شده» (و در صورت پرداخت در محل، ثبت دریافت نقد)
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const session = await getCourierSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "نشست پیک معتبر نیست؛ دوباره وارد شوید." }, { status: 401, headers: noStore });
  }

  const body = await request.json().catch(() => null);
  const action = String(body?.action ?? "");
  const cashCollected = body?.cashCollected === true;
  if (action !== "picked" && action !== "delivered") {
    return NextResponse.json({ ok: false, message: "اقدام نامعتبر است." }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, delivery_method, delivery_person_id, customer_name, customer_phone, customer_email, payment_method, payment_status, total, courier_picked_at, delivered_at"
    )
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.delivery_method !== "courier" || String(order.delivery_person_id ?? "") !== session.courier.id) {
    return NextResponse.json({ ok: false, message: "این سفارش به شما سپرده نشده است." }, { status: 404, headers: noStore });
  }

  const now = new Date().toISOString();
  let update: Record<string, unknown>;
  let message: string;

  if (action === "picked") {
    if (!["new", "confirmed", "baking", "ready"].includes(order.status)) {
      return NextResponse.json(
        { ok: false, message: order.status === "out_for_delivery" ? "این سفارش همین حالا در مسیر ارسال است." : "وضعیت این سفارش برای شروع ارسال مناسب نیست." },
        { status: 409, headers: noStore }
      );
    }
    update = {
      status: "out_for_delivery",
      courier_picked_at: order.courier_picked_at ?? now
    };
    message = "ارسال آغاز شد؛ وضعیت «در مسیر ارسال» برای مشتری ثبت شد.";
  } else {
    if (order.status === "delivered") {
      return NextResponse.json({ ok: false, message: "این سفارش قبلاً تحویل شده است." }, { status: 409, headers: noStore });
    }
    if (!["out_for_delivery", "ready"].includes(order.status)) {
      return NextResponse.json(
        { ok: false, message: "ابتدا «شروع ارسال» را بزنید، سپس تحویل را ثبت کنید." },
        { status: 409, headers: noStore }
      );
    }
    const collectCash = order.payment_method === "cash_on_delivery" && order.payment_status !== "paid" && cashCollected;
    update = {
      status: "delivered",
      delivered_at: order.delivered_at ?? now,
      courier_delivered_at: now,
      courier_picked_at: order.courier_picked_at ?? now
    };
    if (collectCash) {
      update.payment_status = "paid";
      update.paid_at = now;
      update.payment_ref = "نقد دریافت‌شده توسط پیک";
    }
    message = collectCash
      ? "تحویل ثبت شد و دریافت مبلغ نقد هم روی سفارش علامت خورد."
      : "تحویل ثبت شد؛ وضعیت «تحویل‌شده» برای مشتری ثبت شد.";
  }

  const { error } = await supabase.from("orders").update(update).eq("id", order.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "ثبت وضعیت ناموفق بود؛ دوباره تلاش کنید." }, { status: 500, headers: noStore });
  }

  await supabase.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.status,
    to_status: action === "picked" ? "out_for_delivery" : "delivered",
    changed_by: null,
    note:
      action === "picked"
        ? `پیک ${session.courier.fullName} ارسال را آغاز کرد.`
        : `تحویل به مشتری توسط پیک ${session.courier.fullName}`
  });

  try {
    await supabase.from("audit_log").insert({
      admin_id: null,
      action: action === "picked" ? "courier_start_delivery" : "courier_deliver_order",
      entity_type: "order",
      entity_id: order.id,
      old_values: { status: order.status, payment_status: order.payment_status },
      new_values: { status: update.status, payment_status: update.payment_status ?? order.payment_status, courier_id: session.courier.id },
      user_agent: `courier:${session.courier.fullName}`
    });
  } catch {
    // خطای دفتر حسابرسی نباید ثبت وضعیت را خراب کند.
  }

  const notifications = await notifyOrderStatus(
    order.id,
    String(update.status),
    order.order_number,
    order.customer_phone,
    order.customer_email,
    order.customer_name
  );

  if (action === "delivered") {
    try {
      await sendDeliveredReviewReminder(order.id);
    } catch {
      /* یادآوری نظرخواهی اختیاری است؛ تحویل ثبت شده است. */
    }
  }

  const smsNote = notifications.smsSent ? "" : " پیامک ارسال نشد؛ پیکربندی پیامک را بررسی کنید.";
  return NextResponse.json({ ok: true, message: `${message}${smsNote}` }, { headers: noStore });
}
