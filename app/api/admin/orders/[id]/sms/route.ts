import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendSms } from "@/lib/auth/sms";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** پیامک دستی به مشتری سفارش */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const message = String(body?.message ?? "").trim().slice(0, 500);
  if (!message) return NextResponse.json({ ok: false, message: "متن پیام را وارد کنید." }, { status: 400 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_phone")
    .eq("id", params.id)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });

  const result = await sendSms(order.customer_phone, message, "manual");
  await logAdminAction(
    guard.admin.id, "send_order_sms", "order", params.id, null,
    { phone: order.customer_phone, message, sent: result.sent }, requestMeta(request)
  );

  if (!result.sent) {
    return NextResponse.json(
      { ok: false, message: "سامانهٔ پیامک متصل نیست؛ پیام در لاگ ثبت شد. کلید پیامک‌رسان را تنظیم کنید." },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true, message: "پیام ارسال شد." });
}
