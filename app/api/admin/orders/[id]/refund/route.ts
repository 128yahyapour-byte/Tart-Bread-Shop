import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { reverseZarinpalPayment } from "@/lib/payments/zarinpal";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendOrderEventSms } from "@/lib/notifications";
import { refundedSmsMessage } from "@/lib/order";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  /* بازگشت وجه فقط با نقش مدیر و بالاتر؛ مبلغ بازگشت‌شده به کیف پول مشتری می‌رود */
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, payment_method, payment_gateway, payment_authority, payment_status")
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (order.payment_method !== "online" || order.payment_gateway !== "zarinpal" || !order.payment_authority) {
    return NextResponse.json({ ok: false, message: "برای این پرداخت شناسهٔ معتبر زرین‌پال وجود ندارد." }, { status: 409 });
  }
  if (order.payment_status !== "paid") {
    return NextResponse.json({ ok: false, message: "فقط پرداخت موفق را می‌توان بازپرداخت کرد." }, { status: 409 });
  }

  const result = await reverseZarinpalPayment(order.payment_authority);
  if (!result.ok) return NextResponse.json(result, { status: 502 });
  const { data: updated, error } = await supabase.from("orders").update({
    payment_status: "refunded",
    refund_ref: order.payment_authority,
    refunded_at: new Date().toISOString()
  }).eq("id", order.id).eq("payment_status", "paid").select("id").maybeSingle();
  if (error || !updated) {
    return NextResponse.json({ ok: false, message: "زرین‌پال ریورس را پذیرفت، اما ثبت نتیجه در سفارش ناموفق بود؛ وضعیت سفارش را بررسی کنید." }, { status: 503 });
  }

  await logAdminAction(guard.admin.id, "refund_order_zarinpal", "order", order.id, { payment_status: order.payment_status }, { payment_status: "refunded", refund_ref: order.payment_authority }, requestMeta(request));
  /* پیامک انجام بازگشت وجه به مشتری */
  await sendOrderEventSms(order.id, refundedSmsMessage(order.order_number));
  return NextResponse.json({ ok: true, message: String(order.payment_authority).startsWith("TEST-") ? `پرداخت آزمایشی سفارش «${order.order_number}» بازپرداخت شد.` : `پرداخت سفارش «${order.order_number}» با زرین‌پال ریورس شد.` });
}
