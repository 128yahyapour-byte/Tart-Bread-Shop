import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { isCashDrawerDate, tehranDateKey } from "@/lib/cash-drawer";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isCashDrawerDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  field: z.enum(["cash_received", "courier_handover"]),
  value: z.boolean()
});

/** علامت‌زدن «نقد دریافت شد» یا «تحویل به پیک» روی سفارش همان روز */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ سفارش معتبر نیست." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { date, field, value } = parsed.data;

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select(
      "id, order_number, payment_method, delivery_method, status, created_at, cash_received_at, cash_received_by, courier_handover_at, courier_handover_by"
    )
    .eq("id", idParsed.data)
    .maybeSingle();
  if (orderError) {
    return NextResponse.json({ ok: false, message: "خواندن سفارش انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (tehranDateKey(order.created_at) !== date) {
    return NextResponse.json(
      { ok: false, message: "این سفارش مربوط به روز انتخاب‌شده نیست؛ صفحه را تازه کنید." },
      { status: 409 }
    );
  }

  const { data: closed, error: closedError } = await supabase
    .from("daily_cash_closes")
    .select("id")
    .eq("close_date", date)
    .is("reopened_at", null)
    .maybeSingle();
  if (closedError) {
    return NextResponse.json(
      { ok: false, message: "وضعیت بسته‌بودن حساب روز خوانده نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
  if (closed) {
    return NextResponse.json(
      { ok: false, message: "حساب این روز بسته شده است؛ برای تغییر، مدیر ارشد آن را بازگشایی کند." },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  let update: Record<string, unknown>;
  let oldValues: Record<string, unknown>;
  let newValues: Record<string, unknown>;
  let action: string;
  let message: string;

  if (field === "cash_received") {
    if (order.payment_method !== "cash_on_delivery") {
      return NextResponse.json(
        { ok: false, message: "فقط سفارش پرداخت در محل را می‌توان «نقد دریافت شد» کرد." },
        { status: 409 }
      );
    }
    update = {
      cash_received_at: value ? now : null,
      cash_received_by: value ? guard.admin.id : null
    };
    oldValues = { cash_received_at: order.cash_received_at, cash_received_by: order.cash_received_by };
    newValues = update;
    action = value ? "mark_cash_received" : "unmark_cash_received";
    message = value
      ? `نقد سفارش «${order.order_number}» دریافت‌شده ثبت شد.`
      : `علامت «نقد دریافت شد» از سفارش «${order.order_number}» برداشته شد.`;
  } else {
    if (order.delivery_method !== "courier") {
      return NextResponse.json(
        { ok: false, message: "فقط سفارش‌های ارسال با پیک «تحویل به پیک» دارند." },
        { status: 409 }
      );
    }
    update = {
      courier_handover_at: value ? now : null,
      courier_handover_by: value ? guard.admin.id : null
    };
    oldValues = { courier_handover_at: order.courier_handover_at, courier_handover_by: order.courier_handover_by };
    newValues = update;
    action = value ? "mark_courier_handover" : "unmark_courier_handover";
    message = value
      ? `تحویل سفارش «${order.order_number}» به پیک ثبت شد.`
      : `علامت «تحویل به پیک» از سفارش «${order.order_number}» برداشته شد.`;
  }

  const { error } = await supabase.from("orders").update(update).eq("id", order.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "ذخیرهٔ تغییر صندوق روز انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    action,
    "order",
    order.id,
    { ...oldValues, date },
    { ...newValues, date },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, message }, { headers: { "Cache-Control": "private, no-store" } });
}
