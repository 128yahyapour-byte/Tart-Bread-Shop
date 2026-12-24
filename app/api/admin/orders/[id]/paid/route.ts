import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { sendOrderEventSms } from "@/lib/notifications";
import { paymentConfirmedSmsMessage } from "@/lib/order";

export const dynamic = "force-dynamic";

/** تأیید پرداخت دستی (کارت‌به‌کارت) با شمارهٔ پیگیری */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const paymentRef = String(body?.paymentRef ?? "").trim();

  const { data: before } = await supabase
    .from("orders")
    .select("id, order_number, payment_status, payment_method, receipt_path, receipt_status")
    .eq("id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (before.payment_status === "paid") {
    return NextResponse.json({ ok: false, message: "این سفارش قبلاً پرداخت‌شده ثبت شده است." }, { status: 409 });
  }
  if (!["card_to_card", "bank_transfer", "wholesale_credit"].includes(before.payment_method)) {
    return NextResponse.json({ ok: false, message: "تأیید دستی فقط برای پرداخت کارت‌به‌کارت، حواله یا اعتبار عمده مجاز است." }, { status: 409 });
  }
  const approvingReceipt = Boolean(before.receipt_path && before.receipt_status === "pending");
  if (!paymentRef && !approvingReceipt) {
    return NextResponse.json({ ok: false, message: "شمارهٔ پیگیری پرداخت یا رسید در انتظار بررسی لازم است." }, { status: 400 });
  }
  const confirmedRef = paymentRef || "رسید کارت‌به‌کارت تأیید شد";

  let update = supabase
    .from("orders")
    .update({
      payment_status: "paid",
      payment_ref: confirmedRef,
      payment_gateway: "manual",
      paid_at: new Date().toISOString(),
      ...(approvingReceipt ? {
        receipt_status: "approved",
        receipt_review_note: null,
        receipt_reviewed_at: new Date().toISOString(),
        receipt_reviewed_by: guard.admin.id
      } : {})
    })
    .eq("id", params.id)
    .eq("payment_status", "pending");
  if (approvingReceipt) update = update.eq("receipt_status", "pending").eq("receipt_path", before.receipt_path);
  const { error, data: updated } = await update.select("id").maybeSingle();
  if (error || !updated) return NextResponse.json({ ok: false, message: "ثبت پرداخت ناموفق بود یا وضعیت سفارش/رسید تغییر کرده است؛ صفحه را تازه کنید." }, { status: 409 });

  await logAdminAction(
    guard.admin.id, "mark_order_paid", "order", params.id,
    { payment_status: before.payment_status },
    { payment_status: "paid", payment_ref: confirmedRef, receipt_status: approvingReceipt ? "approved" : before.receipt_status },
    requestMeta(request)
  );
  /* پیامک تأیید پرداخت به مشتری */
  await sendOrderEventSms(params.id, paymentConfirmedSmsMessage(before.order_number));
  return NextResponse.json({ ok: true, message: `پرداخت سفارش «${before.order_number}» تأیید شد.` });
}
