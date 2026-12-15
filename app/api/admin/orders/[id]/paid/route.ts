import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** تأیید پرداخت دستی (کارت‌به‌کارت) با شمارهٔ پیگیری */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const paymentRef = String(body?.paymentRef ?? "").trim();
  if (!paymentRef) return NextResponse.json({ ok: false, message: "شمارهٔ پیگیری پرداخت را وارد کنید." }, { status: 400 });

  const { data: before } = await supabase
    .from("orders")
    .select("id, order_number, payment_status, payment_method")
    .eq("id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (before.payment_status === "paid") {
    return NextResponse.json({ ok: false, message: "این سفارش قبلاً پرداخت‌شده ثبت شده است." }, { status: 409 });
  }

  const { error } = await supabase
    .from("orders")
    .update({
      payment_status: "paid",
      payment_ref: paymentRef,
      payment_gateway: "manual",
      paid_at: new Date().toISOString()
    })
    .eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ثبت پرداخت ناموفق بود." }, { status: 500 });

  await logAdminAction(
    guard.admin.id, "mark_order_paid", "order", params.id,
    { payment_status: before.payment_status },
    { payment_status: "paid", payment_ref: paymentRef },
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, message: `پرداخت سفارش «${before.order_number}» تأیید شد.` });
}
