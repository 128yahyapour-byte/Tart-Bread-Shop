import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { posPaymentLabel, posReceiptText } from "@/lib/pos";
import { isSmsReady, sendSms } from "@/lib/auth/sms";
import { isValidPhone, normalizePhone } from "@/lib/auth/otp";

export const dynamic = "force-dynamic";

/** ارسال رسید فروش حضوری با پیامک به شمارهٔ مشتری */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, source, status, customer_name, customer_phone, payment_method, subtotal, discount_amount, total, created_at")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.source !== "pos") {
    return NextResponse.json({ ok: false, message: "فروش حضوری موردنظر پیدا نشد." }, { status: 404 });
  }
  if (order.status === "cancelled" || order.status === "returned") {
    return NextResponse.json({ ok: false, message: "برای فروش ابطال یا مرجوع‌شده رسید پیامکی فرستاده نمی‌شود." }, { status: 409 });
  }
  const phone = normalizePhone(String(order.customer_phone ?? ""));
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل معتبری برای این فروش ثبت نشده است؛ ابتدا شمارهٔ مشتری را وارد کنید." }, { status: 400 });
  }
  if (!(await isSmsReady())) {
    return NextResponse.json({ ok: false, message: "پیکربندی پیامک انجام نشده است؛ کلیدهای پیامک را در تنظیمات پنل وارد کنید." }, { status: 409 });
  }

  const { data: items } = await supabase
    .from("order_items")
    .select("product_name, quantity, unit_price, line_total")
    .eq("order_id", order.id);
  const text = posReceiptText({
    orderNumber: String(order.order_number ?? ""),
    createdAtLabel: formatJalali(new Date(String(order.created_at)), true),
    items: ((items ?? []) as { product_name: string; quantity: number; unit_price: number; line_total: number }[]).map((item) => ({
      name: String(item.product_name ?? ""),
      quantity: Number(item.quantity) || 0,
      unitPrice: Number(item.unit_price) || 0,
      lineTotal: Number(item.line_total) || 0
    })),
    subtotal: Number(order.subtotal) || 0,
    discountAmount: Number(order.discount_amount) || 0,
    total: Number(order.total) || 0,
    paymentMethodLabel: posPaymentLabel(String(order.payment_method ?? "")),
    customerName: String(order.customer_name ?? "")
  });

  const result = await sendSms(phone, text, "manual");
  if (!result.sent) {
    return NextResponse.json({ ok: false, message: "ارسال پیامک انجام نشد؛ وضعیت پیامک را در پنل پیامک‌ها ببینید." }, { status: 502 });
  }
  await logAdminAction(guard.admin.id, "pos_send_receipt_sms", "order", order.id, null, { phone_masked: true }, requestMeta(request));
  return NextResponse.json({ ok: true, message: `رسید فروش برای ${phone} پیامک شد.` });
}
