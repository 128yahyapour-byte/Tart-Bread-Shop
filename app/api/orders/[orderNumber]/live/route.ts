import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { canAccessOrder } from "@/lib/order-access";
import { computeOrderEta } from "@/lib/order-eta";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * خواندن سبک وضعیت لحظه‌ای سفارش برای صفحهٔ پیگیری (بدون رفرش کامل صفحه).
 * دسترسی مثل خود صفحه است: نشست خریدار، کوکی پیگیری همان سفارش، یا کد هدیهٔ گیرنده.
 * فقط وضعیت، پرداخت، زمان تحویل، زمان تقریبی آماده‌شدن و تاریخچه را برمی‌گرداند.
 */
export async function GET(request: Request, { params }: { params: { orderNumber: string } }) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const orderNumber = decodeURIComponent(params.orderNumber);
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, tracking_token_hash, gift_access_code_hash, status, payment_status, receipt_status, receipt_review_note, delivery_method, delivery_date, delivery_time_slot, estimated_ready_at")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404, headers: noStore });

  const giftCode = (new URL(request.url).searchParams.get("gift") ?? "").trim().toUpperCase();
  const giftMatches = Boolean(
    giftCode &&
    order.gift_access_code_hash &&
    createHash("sha256").update(giftCode).digest("hex") === order.gift_access_code_hash
  );
  if (!giftMatches && !(await canAccessOrder(order))) {
    return NextResponse.json({ ok: false, message: "دسترسی به این سفارش ندارید." }, { status: 403, headers: noStore });
  }

  const { data: history } = await supabase
    .from("order_status_history")
    .select("to_status, note, created_at")
    .eq("order_id", order.id)
    .order("created_at");

  return NextResponse.json(
    {
      ok: true,
      live: {
        status: order.status,
        payment_status: order.payment_status,
        receipt_status: order.receipt_status,
        receipt_review_note: order.receipt_review_note,
        delivery_date: order.delivery_date,
        delivery_time_slot: order.delivery_time_slot,
        estimated_ready_at: order.estimated_ready_at,
        eta: computeOrderEta(order),
        history: history ?? []
      }
    },
    { headers: noStore }
  );
}
