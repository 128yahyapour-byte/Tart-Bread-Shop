import { NextResponse } from "next/server";
import { z } from "zod";
import { isIP } from "node:net";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { cancelMessage, orderCancelledSmsMessage } from "@/lib/order";
import { sendSms } from "@/lib/auth/sms";
import { sendWebPushToCustomer } from "@/lib/web-push";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  reason: z.string().max(300).optional()
});

const noStore = { "Cache-Control": "private, no-store" };

/** لغو سفارش توسط مشتری عضو، تا پیش از شروع پخت؛ بازگشت وجه و اعلان‌ها در سرور */
export async function POST(request: Request, { params }: { params: { orderNumber: string } }) {
  const limit = checkRateLimit(request, "order-cancel", 6, 60 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد لغو سفارش زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "برای لغو سفارش، ابتدا وارد حساب خود شوید." },
      { status: 401, headers: noStore }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: zodFirstError(parsed.error, "دلیل لغو معتبر نیست.") },
      { status: 400, headers: noStore }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const orderNumber = decodeURIComponent(params.orderNumber);
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, customer_phone, status, payment_method, payment_status, total, delivery_date, delivery_time_slot, delivery_method")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (orderError) {
    return NextResponse.json({ ok: false, message: "خواندن سفارش انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  }
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404, headers: noStore });
  /* لغو فقط برای خریدار عضو؛ دارندهٔ کد پیگیری گمشده یا گیرندهٔ هدیه حق لغو ندارد */
  if (!order.customer_id || order.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "این سفارش به حساب شما تعلق ندارد." }, { status: 403, headers: noStore });
  }

  const { data, error } = await supabase.rpc("cancel_order_by_customer", {
    p_order_id: order.id,
    p_reason: parsed.data.reason ?? ""
  });
  if (error || !data?.ok) {
    const raw = error?.message ?? "";
    const status = raw.includes("cancel:") ? 409 : 503;
    return NextResponse.json({ ok: false, message: cancelMessage(raw) }, { status, headers: noStore });
  }

  const refunded = Boolean(data.refunded);
  const refundAmount = Number(data.refundAmount ?? 0);

  /* ثبت اقدام مشتری در دفتر حسابرسی؛ این ثبت هرگز جریان لغو را نمی‌بندد */
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = request.headers.get("x-real-ip")?.trim() || forwardedFor || null;
  try {
    await supabase.from("audit_log").insert({
      admin_id: null,
      action: "customer_cancel_order",
      entity_type: "order",
      entity_id: order.id,
      old_values: { status: order.status, payment_status: order.payment_status },
      new_values: { status: "cancelled", reason: parsed.data.reason ?? null, refunded, refund_amount: refundAmount },
      ip_address: ip && isIP(ip) === 4 ? `${ip.split(".").slice(0, 3).join(".")}.0` : null,
      user_agent: request.headers.get("user-agent") ?? null
    });
  } catch {
    // خطای دفتر حسابرسی نباید لغوی که کامل شده را خراب کند.
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");

  /* اعلان درون‌برنامه‌ای */
  try {
    await supabase.from("notifications").insert({
      user_type: "customer",
      user_id: session.customer.id,
      type: "order",
      title: `سفارش ${order.order_number} لغو شد`,
      body: refunded
        ? `مبلغ ${refundAmount.toLocaleString("fa-IR")} تومان به کیف پول حساب شما بازگشت.`
        : "اگر مبلغی پرداخت کرده بودید، هماهنگی بازگشت آن با مجتمع انجام می‌شود.",
      link: `/orders/${order.order_number}`,
      priority: "normal"
    });
  } catch {
    // خطای اعلان درون‌برنامه‌ای نباید جریان لغو را ببندد.
  }

  /* اعلان فشاری در صورت اشتراک */
  try {
    await sendWebPushToCustomer(
      session.customer.id,
      {
        title: `سفارش ${order.order_number} لغو شد`,
        body: refunded ? `مبلغ ${refundAmount.toLocaleString("fa-IR")} تومان به کیف پول شما بازگشت.` : "وضعیت سفارش در صفحهٔ پیگیری ثبت شد.",
        link: `/orders/${order.order_number}`,
        tag: `order-cancel-${order.id}`
      },
      supabase
    );
  } catch {
    // خطای اعلان فشاری نباید جریان لغو را ببندد.
  }

  /* پیامک در صورت تنظیم کلید */
  if (order.customer_phone) {
    try {
      await sendSms(order.customer_phone, orderCancelledSmsMessage(order.order_number, refunded, siteUrl), "order_status");
    } catch {
      // خطای پیامک نباید جریان لغو را ببندد.
    }
  }

  return NextResponse.json(
    {
      ok: true,
      message: refunded
        ? `سفارش لغو شد؛ مبلغ ${refundAmount.toLocaleString("fa-IR")} تومان به کیف پول شما بازگشت.`
        : "سفارش لغو شد.",
      refunded,
      refundAmount
    },
    { headers: noStore }
  );
}
