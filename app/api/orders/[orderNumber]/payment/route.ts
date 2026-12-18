import { NextResponse } from "next/server";
import { canAccessOrder } from "@/lib/order-access";
import { getCustomerSession } from "@/lib/auth/session";
import { initiateZarinpalPayment, isZarinpalRequestPending } from "@/lib/payments/zarinpal";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: { orderNumber: string } }) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const orderNumber = decodeURIComponent(params.orderNumber);
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, tracking_token_hash, customer_phone, customer_email, total, payment_method, payment_status, payment_authority, is_wholesale")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (!(await canAccessOrder(order))) return NextResponse.json({ ok: false, message: "برای ادامهٔ پرداخت، جزئیات سفارش را با شمارهٔ موبایل ثبت‌شده باز کنید." }, { status: 403 });
  if (order.payment_method !== "online") {
    const session = await getCustomerSession();
    if (!order.is_wholesale || !session || session.customer.id !== order.customer_id) {
      return NextResponse.json({ ok: false, message: "این سفارش برای پرداخت آنلاین ثبت نشده است." }, { status: 409 });
    }
    const { data: terms } = await supabase.from("wholesale_customer_terms").select("is_active, payment_methods").eq("customer_id", session.customer.id).maybeSingle();
    if (!terms?.is_active || !(terms.payment_methods ?? []).includes("online")) {
      return NextResponse.json({ ok: false, message: "پرداخت آنلاین در شرایط حساب عمدهٔ شما فعال نیست." }, { status: 403 });
    }
  }
  if (order.payment_status === "paid" || order.payment_status === "refunded") {
    return NextResponse.json({ ok: false, message: "این سفارش نیازی به پرداخت دوباره ندارد." }, { status: 409 });
  }

  if (order.payment_status === "pending" && order.payment_authority) {
    if (isZarinpalRequestPending(order.payment_authority)) {
      return NextResponse.json({ ok: false, message: "پیوند پرداخت در حال دریافت است؛ چند لحظه دیگر دوباره تلاش کنید." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: true, paymentUrl: `https://payment.zarinpal.com/pg/StartPay/${encodeURIComponent(order.payment_authority)}` }, { headers: { "Cache-Control": "no-store" } });
  }
  const result = await initiateZarinpalPayment(supabase, order);
  if (!result.ok) return NextResponse.json(result, { status: 503 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
