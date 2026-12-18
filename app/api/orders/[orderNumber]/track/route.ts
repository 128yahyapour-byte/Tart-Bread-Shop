import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizePhone } from "@/lib/auth/otp";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { computeOrderEta } from "@/lib/order-eta";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ phone: z.string().min(8).max(20) });

export async function POST(request: Request, { params }: { params: { orderNumber: string } }) {
  const limit = checkRateLimit(request, "order-track", 12, 10 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد تلاش‌های پیگیری زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "شمارهٔ سفارش یا موبایل درست نیست." }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const orderNumber = decodeURIComponent(params.orderNumber);
  const phone = normalizePhone(parsed.data.phone);
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, delivery_method, delivery_address, delivery_city, delivery_zone_id, delivery_time_slot, delivery_date, payment_method, payment_status, receipt_status, receipt_review_note, status, subtotal, shipping_cost, discount_amount, discount_code, discount_type, referral_discount_amount, referral_code, total, cancellation_reason, created_at, estimated_ready_at")
    .eq("order_number", orderNumber)
    .eq("customer_phone", phone)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ ok: false, message: "سفارشی با این شماره و موبایل پیدا نشد." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const [itemsResult, historyResult] = await Promise.all([
    supabase.from("order_items").select("product_name, quantity, unit_price, line_total").eq("order_id", order.id).order("product_name"),
    supabase.from("order_status_history").select("to_status, note, created_at").eq("order_id", order.id).order("created_at")
  ]);
  if (itemsResult.error || historyResult.error) {
    return NextResponse.json({ ok: false, message: "وضعیت سفارش بارگذاری نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error: tokenError } = await supabase.from("orders").update({ tracking_token_hash: tokenHash }).eq("id", order.id);
  if (tokenError) return NextResponse.json({ ok: false, message: "دسترسی امن سفارش ساخته نشد؛ دوباره تلاش کنید." }, { status: 503 });

  const response = NextResponse.json({
    ok: true,
    order: { ...order, items: itemsResult.data ?? [], history: historyResult.data ?? [], eta: computeOrderEta(order) }
  }, { headers: { "Cache-Control": "no-store" } });
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    maxAge: 60 * 60 * 24 * 30
  };
  response.cookies.set(`tart_track_${order.order_number}`, token, { ...cookieOptions, path: `/orders/${order.order_number}` });
  response.cookies.set(`tart_order_${order.order_number}`, token, { ...cookieOptions, path: `/api/orders/${order.order_number}` });
  return response;
}
