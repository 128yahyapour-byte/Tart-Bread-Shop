import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { isSmsReady, sendSms } from "@/lib/auth/sms";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { posPaymentLabel } from "@/lib/pos";

export const dynamic = "force-dynamic";

/** ارسال پیامک خلاصهٔ رسید فروش حضوری برای مشتری */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, source, status, total, discount_amount, payment_method, customer_name, customer_phone, created_at")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.source !== "pos") return NextResponse.json({ ok: false, message: "فروش حضوری پیدا نشد." }, { status: 404 });
  if (order.status === "cancelled" || order.status === "returned") {
    return NextResponse.json({ ok: false, message: "برای فروش ابطال یا مرجوع‌شده رسید پیامکی فرستاده نمی‌شود." }, { status: 409 });
  }
  const phone = String(order.customer_phone ?? "").trim();
  if (!/^09\d{9}$/.test(phone)) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل معتبری برای این فروش ثبت نشده است." }, { status: 400 });
  }
  if (!(await isSmsReady())) {
    return NextResponse.json({ ok: false, message: "کلید پیامک تنظیم نشده است؛ ارسال پیامک در دسترس نیست." }, { status: 409 });
  }
  const { data: items } = await supabase.from("order_items").select("product_name, quantity").eq("order_id", order.id);
  const lines = ((items ?? []) as any[]).map((item) => `${item.product_name} ×${Number(item.quantity) || 0}`);
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
  const message = [
    `رسید فروش حضوری نان تارت — ${order.order_number}`,
    `تاریخ: ${formatJalali(order.created_at, true)}`,
    lines.length ? lines.join("، ") : "",
    order.discount_amount > 0 ? `تخفیف: ${Number(order.discount_amount).toLocaleString("fa-IR")} تومان` : "",
    `مبلغ: ${Number(order.total).toLocaleString("fa-IR")} تومان — ${posPaymentLabel(String(order.payment_method))}`,
    `پیگیری: ${site}/orders/${order.order_number}`
  ].filter(Boolean).join("\n");
  const sms = await sendSms(phone, message, "order_status");
  if (!sms.sent) return NextResponse.json({ ok: false, message: "ارسال پیامک انجام نشد؛ وضعیت اتصال پیامک را بررسی کنید." }, { status: 502 });
  await logAdminAction(guard.admin.id, "send_pos_receipt_sms", "order", order.id, null, { phone: `${phone.slice(0, 4)}…` }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "رسید فروش حضوری به شمارهٔ مشتری پیامک شد." });
}
