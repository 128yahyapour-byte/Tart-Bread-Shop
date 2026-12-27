import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("open"),
    openingCash: z.number().int().min(0, "موجودی اولیهٔ صندوق نمی‌تواند منفی باشد.").max(1000000000)
  }),
  z.object({
    action: z.literal("close"),
    countedCash: z.number().int().min(0, "مبلغ شمارش‌شده نمی‌تواند منفی باشد.").max(1000000000),
    note: z.string().trim().max(400).optional().or(z.literal(""))
  }),
  z.object({
    action: z.literal("reopen"),
    shiftId: z.string().uuid().optional(),
    note: z.string().trim().min(2, "دلیل بازگشایی را بنویسید.").max(400)
  })
]);

/**
 * شیفت صندوق حضوری: باز کردن با موجودی اولیه، بستن با شمارش نقد و ثبت اختلاف،
 * و بازگشایی شیفت بسته‌شده فقط توسط مدیر ارشد.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const input = parsed.data;

  const minimumRole = input.action === "reopen" ? "super_admin" : "staff";
  const guard = await requireApiAdmin(minimumRole, "pos.shift");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const now = new Date().toISOString();

  if (input.action === "open") {
    const { data: openShift } = await supabase
      .from("pos_shifts")
      .select("id")
      .is("closed_at", null)
      .limit(1)
      .maybeSingle();
    if (openShift) return NextResponse.json({ ok: false, message: "صندوق همین حالا باز است؛ ابتدا شیفت را ببندید." }, { status: 409 });
    const { data: created, error } = await supabase
      .from("pos_shifts")
      .insert({ opened_by: guard.admin.id, opened_at: now, opening_cash: input.openingCash })
      .select("id")
      .maybeSingle();
    if (error || !created) {
      return NextResponse.json({ ok: false, message: "باز کردن صندوق انجام نشد؛ اجرای مهاجرت صندوق را بررسی کنید." }, { status: 500 });
    }
    await logAdminAction(guard.admin.id, "pos_shift_open", "pos_shift", created.id, null, { opening_cash: input.openingCash }, requestMeta(request));
    return NextResponse.json({ ok: true, message: "صندوق باز شد؛ فروش‌های حضوری ثبت می‌شوند." });
  }

  if (input.action === "close") {
    const { data: shift } = await supabase
      .from("pos_shifts")
      .select("id, opening_cash")
      .is("closed_at", null)
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!shift) return NextResponse.json({ ok: false, message: "شیفت بازی برای بستن وجود ندارد." }, { status: 409 });
    const { data: sales } = await supabase
      .from("orders")
      .select("total, payment_method, status")
      .eq("pos_shift_id", shift.id);
    let cashSales = 0;
    for (const row of (sales ?? []) as { total: number; payment_method: string; status: string }[]) {
      if (row.status === "cancelled" || row.status === "returned") continue;
      if (row.payment_method === "cash_on_delivery") cashSales += Number(row.total) || 0;
    }
    const expectedCash = (Number(shift.opening_cash) || 0) + cashSales;
    const difference = input.countedCash - expectedCash;
    const { error } = await supabase
      .from("pos_shifts")
      .update({
        closed_at: now,
        closed_by: guard.admin.id,
        counted_cash: input.countedCash,
        expected_cash: expectedCash,
        difference,
        note: input.note || null
      })
      .eq("id", shift.id)
      .is("closed_at", null);
    if (error) return NextResponse.json({ ok: false, message: "بستن صندوق انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
    await logAdminAction(
      guard.admin.id,
      "pos_shift_close",
      "pos_shift",
      shift.id,
      { opening_cash: shift.opening_cash },
      { expected_cash: expectedCash, counted_cash: input.countedCash, difference, note: input.note || null },
      requestMeta(request)
    );
    const diffText = difference === 0
      ? "بدون اختلاف"
      : difference > 0
        ? `${difference.toLocaleString("fa-IR")} تومان اضافه`
        : `${Math.abs(difference).toLocaleString("fa-IR")} تومان کمبود`;
    return NextResponse.json({ ok: true, message: `صندوق بسته شد؛ ${diffText}.` });
  }

  const { data: target } = input.shiftId
    ? await supabase.from("pos_shifts").select("id, closed_at, reopened_at").eq("id", input.shiftId).maybeSingle()
    : await supabase
        .from("pos_shifts")
        .select("id, closed_at, reopened_at")
        .not("closed_at", "is", null)
        .order("closed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
  if (!target || !target.closed_at) {
    return NextResponse.json({ ok: false, message: "شیفت بسته‌شده‌ای برای بازگشایی پیدا نشد." }, { status: 409 });
  }
  const { data: openShift } = await supabase.from("pos_shifts").select("id").is("closed_at", null).limit(1).maybeSingle();
  if (openShift) return NextResponse.json({ ok: false, message: "ابتدا شیفت باز فعلی را ببندید، سپس شیفت قبل را باز کنید." }, { status: 409 });

  const { error: reopenError } = await supabase
    .from("pos_shifts")
    .update({ closed_at: null, reopened_by: guard.admin.id, reopened_at: now, reopen_note: input.note })
    .eq("id", target.id);
  if (reopenError) return NextResponse.json({ ok: false, message: "بازگشایی شیفت انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  await logAdminAction(guard.admin.id, "pos_shift_reopen", "pos_shift", target.id, { closed_at: target.closed_at }, { reopen_note: input.note }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "شیفت بسته‌شده بازگشایی شد." });
}
