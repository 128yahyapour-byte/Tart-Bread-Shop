import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { notifyOrderStatus } from "@/lib/notifications";
import { sendDeliveredReviewReminder } from "@/lib/review-reminder";

export const dynamic = "force-dynamic";

const statusFlow = ["new", "confirmed", "baking", "ready", "out_for_delivery", "delivered"] as const;
const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

/** تغییر وضعیت سفارش + ثبت در تاریخچه + لاگ (لغو نیازمند دلیل) */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const toStatus = String(body?.status ?? "");
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (!statusLabels[toStatus]) return NextResponse.json({ ok: false, message: "وضعیت نامعتبر است." }, { status: 400 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, customer_id, customer_name, customer_phone, customer_email, payment_status, cancellation_reason, cancelled_at")
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });

  if (toStatus === "cancelled" && !note) {
    return NextResponse.json({ ok: false, message: "برای لغو سفارش، دلیل لغو را بنویسید." }, { status: 400 });
  }

  const update: Record<string, unknown> = { status: toStatus };
  if (toStatus === "cancelled") {
    update.cancellation_reason = note || null;
    update.cancelled_by = guard.admin.id;
    update.cancelled_at = new Date().toISOString();
  }
  if (toStatus === "delivered") update.delivered_at = new Date().toISOString();

  const { error } = await supabase.from("orders").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "تغییر وضعیت ناموفق بود." }, { status: 500 });

  await supabase.from("order_status_history").insert({
    order_id: params.id,
    from_status: order.status,
    to_status: toStatus,
    changed_by: guard.admin.id,
    note: note || null
  });
  await logAdminAction(
    guard.admin.id, "update_order_status", "order", params.id,
    { status: order.status }, { status: toStatus, note: note || null }, requestMeta(request)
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
  const smsNote = notifications.smsSent ? "" : " پیامک ارسال نشد؛ کلید کاوه‌نگار و اتصال آن را بررسی کنید. تلاش در sms_log ثبت شد.";
  const emailNote = order.customer_email && !notifications.emailSent
    ? " ایمیل ارسال نشد؛ کلید RESEND_API_KEY و فرستندهٔ تأییدشدهٔ RESEND_FROM_EMAIL را بررسی کنید."
    : "";

  return NextResponse.json({ ok: true, message: `وضعیت سفارش «${order.order_number}» به «${statusLabels[toStatus]}» تغییر کرد.${smsNote}${emailNote}` });
}
