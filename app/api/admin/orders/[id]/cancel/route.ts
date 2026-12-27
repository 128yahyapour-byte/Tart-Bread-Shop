import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { formatToman } from "@/lib/money";
import { notifyOrderStatus } from "@/lib/notifications";
import { orderStatusMessage } from "@/lib/order";

export const dynamic = "force-dynamic";

/**
 * لغو سفارش از پنل مدیریت: دلیل الزامی است و در صورت پرداخت، مدیر می‌تواند
 * مبلغ را به کیف پول مشتری برگرداند (تریگرهای کیف پول با تغییر payment_status
 * به refunded مبلغ را ثبت می‌کنند). تاریخچه، گزارش رویداد و پیامک مشتری هم ثبت می‌شود.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant", "orders.status");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason) {
    return NextResponse.json({ ok: false, message: "برای لغو سفارش، دلیل لغو را بنویسید." }, { status: 400 });
  }
  if (reason.length > 300) {
    return NextResponse.json({ ok: false, message: "دلیل لغو حداکثر ۳۰۰ نویسه است." }, { status: 400 });
  }
  const wantsRefund = body?.refund === true;

  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, customer_id, customer_name, customer_phone, customer_email, payment_method, payment_status, payment_authority, total, receipt_status"
    )
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (order.status === "cancelled") {
    return NextResponse.json({ ok: false, message: "این سفارش قبلاً لغو شده است." }, { status: 409 });
  }
  if (order.status === "returned") {
    return NextResponse.json({ ok: false, message: "این سفارش مرجوع شده است و دوباره لغو نمی‌شود." }, { status: 409 });
  }

  const paid = order.payment_status === "paid";
  const total = Math.max(Number(order.total) || 0, 0);
  const refunding = wantsRefund && paid && total > 0;
  if (refunding && !hasAdminPermission(guard.admin, "orders.refund")) {
    return NextResponse.json({ ok: false, message: "برای بازگشت وجه به کیف پول، دسترسی «بازپرداخت و برگشت پرداخت» لازم است." }, { status: 403 });
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = {
    status: "cancelled",
    cancellation_reason: reason,
    cancelled_by: guard.admin.id,
    cancelled_at: now
  };
  if (refunding) {
    update.payment_status = "refunded";
    update.refund_ref = order.payment_authority ?? null;
    update.refunded_at = now;
  }
  if (order.receipt_status === "pending" && !paid) {
    update.receipt_status = "rejected";
    update.receipt_review_note = "سفارش توسط مدیریت لغو شد؛ رسید بررسی نشد.";
    update.receipt_reviewed_at = now;
  }

  const { error } = await supabase.from("orders").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "لغو سفارش ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });

  await supabase.from("order_status_history").insert({
    order_id: params.id,
    from_status: order.status,
    to_status: "cancelled",
    changed_by: guard.admin.id,
    note: `لغو سفارش توسط مدیریت — ${reason}`
  });
  await logAdminAction(
    guard.admin.id,
    "cancel_order",
    "order",
    params.id,
    { status: order.status, payment_status: order.payment_status },
    { status: "cancelled", reason, refunded: refunding, refund_amount: refunding ? total : 0 },
    requestMeta(request)
  );

  const walletRefund = refunding && Boolean(order.customer_id);
  const smsMessage = walletRefund
    ? `سفارش ${order.order_number} لغو شد و مبلغ ${formatToman(total, false)} تومان به کیف پول شما بازگشت.`
    : orderStatusMessage(order.order_number, "cancelled");
  let smsSent = false;
  try {
    const notifications = await notifyOrderStatus(
      params.id,
      "cancelled",
      order.order_number,
      order.customer_phone,
      order.customer_email,
      order.customer_name,
      smsMessage
    );
    smsSent = notifications.smsSent;
  } catch {
    // خطای اعلان نباید لغوی را که ثبت شده خراب کند.
  }

  const refundNote = walletRefund
    ? ` مبلغ ${formatToman(total, false)} تومان به کیف پول مشتری برگشت.`
    : refunding && !order.customer_id
      ? " سفارش حساب مشتری ندارد؛ مبلغ بازگشتی را دستی به مشتری برگردانید."
      : paid && !refunding
        ? " پرداخت سفارش برگشت داده نشد."
        : "";
  const smsNote = smsSent ? "" : " پیامک ارسال نشد؛ پیکربندی پیامک را بررسی کنید.";
  return NextResponse.json({ ok: true, message: `سفارش «${order.order_number}» لغو شد.${refundNote}${smsNote}` });
}
