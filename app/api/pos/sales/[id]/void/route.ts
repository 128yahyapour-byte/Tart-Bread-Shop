import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { tehranToday } from "@/lib/admin/tehran";
import { tehranDateKey } from "@/lib/cash-drawer";
import { sendSms, isSmsReady } from "@/lib/auth/sms";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(["cancel", "return"]),
  reason: z.string().trim().min(2, "دلیل ابطال یا مرجوعی را بنویسید.").max(300, "دلیل حداکثر ۳۰۰ نویسه است.")
});

/** ابطال یا مرجوعی فروش حضوری با برگرداندن موجودی امروز و ثبت در تاریخچه */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, source, status, total, customer_phone, created_at, pos_shift_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.source !== "pos") {
    return NextResponse.json({ ok: false, message: "فروش حضوری موردنظر پیدا نشد." }, { status: 404 });
  }
  if (["cancelled", "returned"].includes(String(order.status))) {
    return NextResponse.json({ ok: false, message: "این فروش قبلاً ابطال یا مرجوع شده است." }, { status: 409 });
  }

  let shiftClosed = false;
  if (order.pos_shift_id) {
    const { data: shift } = await supabase.from("pos_shifts").select("closed_at").eq("id", order.pos_shift_id).maybeSingle();
    shiftClosed = Boolean(shift?.closed_at);
  }
  const isToday = tehranDateKey(order.created_at) === tehranToday();
  if ((!isToday || shiftClosed) && guard.admin.role !== "super_admin") {
    return NextResponse.json(
      { ok: false, message: "ابطال یا مرجوعی فروش روزهای گذشته یا بعد از بستن شیفت فقط برای مدیر ارشد مجاز است." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase.rpc("void_pos_sale", {
    p_order_id: order.id,
    p_admin_id: guard.admin.id,
    p_reason: parsed.data.reason,
    p_kind: parsed.data.kind
  });
  if (error || !data?.ok) {
    const raw = error?.message ?? "";
    return NextResponse.json(
      { ok: false, message: data?.message ?? (raw.includes("does not exist") ? "اجرای مهاجرت صندوق حضوری لازم است." : "ابطال فروش انجام نشد؛ دوباره تلاش کنید.") },
      { status: raw.includes("does not exist") ? 503 : 409 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    parsed.data.kind === "return" ? "return_pos_sale" : "cancel_pos_sale",
    "order",
    order.id,
    { status: order.status, payment_status: "paid" },
    { status: data.status, refunded_amount: data.refundedAmount, reason: parsed.data.reason },
    requestMeta(request)
  );

  let smsNote = "";
  const phone = String(order.customer_phone ?? "").trim();
  if (/^09\d{9}$/.test(phone) && (await isSmsReady())) {
    const sms = await sendSms(
      phone,
      `فروش حضوری ${order.order_number} ${parsed.data.kind === "return" ? "مرجوع" : "ابطال"} شد. مبلغ ${Number(data.refundedAmount || 0).toLocaleString("fa-IR")} تومان بازگردانده شد.`,
      "order_status"
    );
    if (!sms.sent) smsNote = " پیامک اطلاع‌رسانی ارسال نشد.";
  }

  return NextResponse.json({
    ok: true,
    status: data.status,
    refundedAmount: data.refundedAmount,
    message: `${parsed.data.kind === "return" ? "مرجوعی" : "ابطال"} فروش «${order.order_number}» ثبت شد و موجودی نان‌ها برگشت.${smsNote}`
  });
}
