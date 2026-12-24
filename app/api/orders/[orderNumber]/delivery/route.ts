import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessOrder } from "@/lib/order-access";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { DELIVERY_SLOTS, isDeliveryDate, isDeliveryMethod } from "@/lib/delivery-slots";
import { rescheduleMessage, deliveryRescheduledSmsMessage } from "@/lib/order";
import { sendOrderEventSms } from "@/lib/notifications";
import { formatJalali } from "@/lib/jalali";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isDeliveryDate, "روز تحویل معتبر نیست."),
  slot: z.enum(DELIVERY_SLOTS)
});

const noStore = { "Cache-Control": "private, no-store" };

/** تغییر روز و بازهٔ تحویل توسط مشتری پیش از شروع پخت */
export async function POST(request: Request, { params }: { params: { orderNumber: string } }) {
  const limit = checkRateLimit(request, "order-reschedule", 12, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تغییر زمان تحویل زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: zodFirstError(parsed.error, "روز یا بازهٔ تحویل معتبر نیست.") },
      { status: 400, headers: noStore }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const orderNumber = decodeURIComponent(params.orderNumber);
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, tracking_token_hash, status, delivery_method, delivery_date, delivery_time_slot")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (orderError) {
    return NextResponse.json({ ok: false, message: "خواندن سفارش انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  }
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404, headers: noStore });
  if (!(await canAccessOrder(order))) {
    return NextResponse.json(
      { ok: false, message: "برای تغییر زمان تحویل، ابتدا سفارش را با موبایل ثبت‌شده پیگیری کنید." },
      { status: 403, headers: noStore }
    );
  }
  if (!isDeliveryMethod(order.delivery_method)) {
    return NextResponse.json({ ok: false, message: "روش تحویل این سفارش مشخص نیست؛ با مجتمع تماس بگیرید." }, { status: 409, headers: noStore });
  }
  if (order.status !== "new" && order.status !== "confirmed") {
    return NextResponse.json({ ok: false, message: "زمان تحویل فقط تا پیش از شروع پخت قابل تغییر است." }, { status: 409, headers: noStore });
  }

  const { data, error } = await supabase.rpc("reschedule_order_delivery", {
    p_order_id: order.id,
    p_delivery_date: parsed.data.date,
    p_delivery_time_slot: parsed.data.slot
  });

  if (error || !data?.ok) {
    const raw = error?.message ?? "";
    const status = raw.includes("reschedule:") || raw.includes("checkout:blackout") ? 409 : 503;
    return NextResponse.json({ ok: false, message: rescheduleMessage(raw) }, { status, headers: noStore });
  }

  /* پیامک تأیید زمان تازهٔ تحویل؛ خطای آن پاسخ موفق را خراب نمی‌کند */
  if (!data.unchanged) {
    const whenDate = new Date(`${parsed.data.date}T12:00:00+03:30`);
    await sendOrderEventSms(order.id, deliveryRescheduledSmsMessage(order.order_number, `${formatJalali(whenDate, true)}، بازهٔ ${parsed.data.slot}`));
  }

  return NextResponse.json(
    {
      ok: true,
      message: data.unchanged ? "زمان تحویل همین بود." : "زمان تحویل سفارش تغییر کرد.",
      unchanged: Boolean(data.unchanged),
      deliveryDate: parsed.data.date,
      deliveryTimeSlot: parsed.data.slot
    },
    { headers: noStore }
  );
}
