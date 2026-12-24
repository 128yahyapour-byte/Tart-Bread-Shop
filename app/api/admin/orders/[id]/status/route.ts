import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { notifyOrderStatus } from "@/lib/notifications";
import { sendDeliveredReviewReminder } from "@/lib/review-reminder";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

/**
 * تغییر وضعیت سفارش + ثبت در تاریخچه + لاگ (لغو نیازمند دلیل).
 * با `undo: true` و `fromStatus` همان تغییر وضعیت برگردانده می‌شود، فقط وقتی
 * وضعیت سفارش از آن پس عوض نشده باشد و قواعد همین مسیر رعایت شود.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const undo = body?.undo === true;
  const toStatus = String(body?.status ?? "");
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  const fromStatus = typeof body?.fromStatus === "string" ? body.fromStatus : "";
  if (!statusLabels[toStatus]) return NextResponse.json({ ok: false, message: "وضعیت نامعتبر است." }, { status: 400 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, customer_id, customer_name, customer_phone, customer_email, payment_status, cancellation_reason, cancelled_at, delivered_at")
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });

  if (undo) {
    /* برگرداندن فقط تا وقتی وضعیت سفارش از آن پس دست‌نخورده مانده باشد */
    if (!fromStatus || order.status !== fromStatus) {
      return NextResponse.json(
        { ok: false, message: "وضعیت سفارش از آن پس تغییر کرده است؛ برگرداندن این تغییر ممکن نیست." },
        { status: 409 }
      );
    }
    if (order.status === toStatus) {
      return NextResponse.json({ ok: false, message: "سفارش هم‌اکنون در همین وضعیت است." }, { status: 409 });
    }
  }

  /* قاعدهٔ موجود: لغو سفارش دلیل لازم دارد */
  const cancellationNote = note || (undo ? String(order.cancellation_reason ?? "").trim() : "");
  if (toStatus === "cancelled" && !cancellationNote) {
    return NextResponse.json({ ok: false, message: "برای لغو سفارش، دلیل لغو را بنویسید." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { status: toStatus };
  if (toStatus === "cancelled") {
    update.cancellation_reason = cancellationNote || null;
    update.cancelled_by = guard.admin.id;
    update.cancelled_at = now;
  } else if (undo) {
    /* برگشت از لغو: اطلاعات لغو مثل قبل پاک می‌شود */
    update.cancellation_reason = null;
    update.cancelled_by = null;
    update.cancelled_at = null;
  }
  if (toStatus === "delivered") {
    update.delivered_at = undo ? order.delivered_at ?? now : now;
  } else if (undo) {
    update.delivered_at = null;
  }

  const { error } = await supabase.from("orders").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "تغییر وضعیت ناموفق بود." }, { status: 500 });

  await supabase.from("order_status_history").insert({
    order_id: params.id,
    from_status: order.status,
    to_status: toStatus,
    changed_by: guard.admin.id,
    note: undo ? (toStatus === "cancelled" ? cancellationNote || "برگرداندن تغییر وضعیت" : "برگرداندن تغییر وضعیت") : note || null
  });
  await logAdminAction(
    guard.admin.id, undo ? "undo_order_status" : "update_order_status", "order", params.id,
    { status: order.status }, { status: toStatus, note: note || null, undo }, requestMeta(request)
  );

  // پیامک هر تغییر وضعیت به مشتری؛ در صورت نبود تنظیم، نتیجهٔ فارسی و sms_log برمی‌گردد.
  const notifications = await notifyOrderStatus(params.id, toStatus, order.order_number, order.customer_phone, order.customer_email, order.customer_name);

  // یادآوری یک‌بارهٔ نظرخواهی برای سفارش تحویل‌شده؛ خطای آن هرگز تغییر وضعیت را خراب نمی‌کند.
  if (toStatus === "delivered") {
    try {
      await sendDeliveredReviewReminder(params.id);
    } catch {
      /* یادآوری نظرخواهی اختیاری است؛ وضعیت سفارش ثبت شده است. */
    }
  }
  const smsNote = notifications.smsSent ? "" : " پیامک ارسال نشد؛ پیکربندی فراپیامک را بررسی کنید. تلاش در sms_log ثبت شد.";
  const emailNote = order.customer_email && !notifications.emailSent
    ? " ایمیل ارسال نشد؛ کلید RESEND_API_KEY و فرستندهٔ تأییدشدهٔ RESEND_FROM_EMAIL را بررسی کنید."
    : "";

  const actionText = undo
    ? `وضعیت سفارش «${order.order_number}» به «${statusLabels[toStatus]}» برگردانده شد.`
    : `وضعیت سفارش «${order.order_number}» به «${statusLabels[toStatus]}» تغییر کرد.`;
  return NextResponse.json({ ok: true, message: `${actionText}${smsNote}${emailNote}` });
}
