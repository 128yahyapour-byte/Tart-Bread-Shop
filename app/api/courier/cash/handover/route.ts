import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCourierSession } from "@/lib/courier-panel";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  countedAmount: z.number().int().min(0, "مبلغ شمارش‌شده باید صفر یا بیشتر باشد."),
  note: z.string().trim().max(400, "یادداشت حداکثر ۴۰۰ نویسه است.").optional().or(z.literal(""))
});

/** ثبت تحویل نقدهای دست پیک به صندوق؛ هر سفارش فقط یک بار در یک تحویل می‌آید */
export async function POST(request: Request) {
  const session = await getCourierSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "نشست پیک معتبر نیست؛ دوباره وارد شوید." }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("id, order_number, total")
    .eq("delivery_person_id", session.courier.id)
    .eq("delivery_method", "courier")
    .eq("payment_method", "cash_on_delivery")
    .eq("payment_status", "paid")
    .eq("status", "delivered")
    .is("courier_cash_handover_id", null);
  if (ordersError) return NextResponse.json({ ok: false, message: "خواندن نقدهای دست پیک انجام نشد." }, { status: 503 });
  const rows = (orders ?? []) as { id: string; order_number: string; total: number }[];
  if (!rows.length) {
    return NextResponse.json({ ok: false, message: "نقد تحویل‌نشده‌ای برای شما ثبت نشده است." }, { status: 409 });
  }

  const amount = rows.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
  const orderIds = rows.map((row) => String(row.id));
  const countedAmount = parsed.data.countedAmount;
  const difference = countedAmount - amount;
  const now = new Date().toISOString();

  const { data: created, error: insertError } = await supabase
    .from("courier_cash_handovers")
    .insert({
      courier_id: session.courier.id,
      amount,
      counted_amount: countedAmount,
      difference,
      order_count: rows.length,
      order_ids: orderIds,
      note: parsed.data.note || null,
      status: "pending",
      created_at: now
    })
    .select("id")
    .maybeSingle();
  if (insertError || !created) {
    return NextResponse.json({ ok: false, message: "ثبت تحویل نقد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  const { error: linkError } = await supabase
    .from("orders")
    .update({ courier_cash_handover_id: created.id })
    .in("id", orderIds)
    .is("courier_cash_handover_id", null);
  if (linkError) {
    await supabase.from("courier_cash_handovers").delete().eq("id", created.id);
    return NextResponse.json({ ok: false, message: "ثبت تحویل نقد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  try {
    await supabase.from("audit_log").insert({
      admin_id: null,
      action: "courier_cash_handover",
      entity_type: "courier_cash_handover",
      entity_id: created.id,
      old_values: null,
      new_values: { courier_id: session.courier.id, amount, counted_amount: countedAmount, difference, order_count: rows.length },
      user_agent: `courier:${session.courier.fullName}`
    });
  } catch {
    /* خطای دفتر حسابرسی مانع ثبت تحویل نیست. */
  }

  const diffNote = difference === 0 ? "" : difference > 0 ? ` اختلاف ${difference.toLocaleString("fa-IR")} تومان اضافه شمارش شد.` : ` اختلاف ${Math.abs(difference).toLocaleString("fa-IR")} تومان کمبود دارد.`;
  return NextResponse.json({
    ok: true,
    handoverId: created.id,
    amount,
    difference,
    message: `تحویل نقد ${rows.length.toLocaleString("fa-IR")} سفارش به مبلغ ${amount.toLocaleString("fa-IR")} تومان ثبت شد و در انتظار تأیید صندوق است.${diffNote}`
  });
}
