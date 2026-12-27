import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), openingCash: z.number().int().min(0, "مبلغ شروع شیفت باید صفر یا بیشتر باشد.") }),
  z.object({
    action: z.literal("close"),
    countedCash: z.number().int().min(0, "مبلغ نقد شمارش‌شده باید صفر یا بیشتر باشد."),
    note: z.string().trim().max(400).optional().or(z.literal(""))
  }),
  z.object({
    action: z.literal("reopen"),
    shiftId: z.string().uuid().optional(),
    note: z.string().trim().min(2, "برای بازگشایی شیفت، یادداشت بنویسید.").max(400)
  })
]);

/** بازکردن، بستن و بازگشایی شیفت صندوق فروش حضوری */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const input = parsed.data;

  if (input.action === "open") {
    const { data: existing } = await supabase.from("pos_shifts").select("id, opened_at").is("closed_at", null).order("opened_at", { ascending: false }).maybeSingle();
    if (existing) {
      return NextResponse.json({ ok: false, message: "یک شیفت باز از قبل وجود دارد؛ ابتدا آن را ببندید." }, { status: 409 });
    }
    const { data: created, error } = await supabase
      .from("pos_shifts")
      .insert({ opened_by: guard.admin.id, opening_cash: input.openingCash, opened_at: new Date().toISOString() })
      .select("id")
      .maybeSingle();
    if (error || !created) return NextResponse.json({ ok: false, message: "بازکردن شیفت صندوق انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
    await logAdminAction(guard.admin.id, "open_pos_shift", "pos_shift", String(created.id), null, { opening_cash: input.openingCash }, requestMeta(request));
    return NextResponse.json({ ok: true, shiftId: created.id, message: "شیفت صندوق باز شد؛ حالا می‌توانید فروش حضوری ثبت کنید." });
  }

  if (input.action === "close") {
    const { data: shift } = await supabase.from("pos_shifts").select("*").is("closed_at", null).order("opened_at", { ascending: false }).maybeSingle();
    if (!shift) return NextResponse.json({ ok: false, message: "شیفت بازی برای بستن وجود ندارد." }, { status: 409 });
    const { data: sales } = await supabase.from("orders").select("total, payment_method, status").eq("pos_shift_id", shift.id);
    let cashSales = 0;
    for (const row of (sales ?? []) as any[]) {
      if (row.status === "cancelled" || row.status === "returned") continue;
      if (row.payment_method === "cash_on_delivery") cashSales += Number(row.total) || 0;
    }
    const expectedCash = (Number(shift.opening_cash) || 0) + cashSales;
    const difference = input.countedCash - expectedCash;
    const { error } = await supabase
      .from("pos_shifts")
      .update({
        closed_at: new Date().toISOString(),
        closed_by: guard.admin.id,
        counted_cash: input.countedCash,
        expected_cash: expectedCash,
        difference,
        note: input.note || null
      })
      .eq("id", shift.id)
      .is("closed_at", null);
    if (error) return NextResponse.json({ ok: false, message: "بستن شیفت صندوق انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
    await logAdminAction(
      guard.admin.id,
      "close_pos_shift",
      "pos_shift",
      String(shift.id),
      { closed_at: null },
      { counted_cash: input.countedCash, expected_cash: expectedCash, difference, note: input.note || null },
      requestMeta(request)
    );
    return NextResponse.json({
      ok: true,
      shiftId: shift.id,
      expectedCash,
      difference,
      message: `شیفت بسته شد. مبلغ مورد انتظار ${expectedCash.toLocaleString("fa-IR")} تومان و اختلاف ${difference.toLocaleString("fa-IR")} تومان ثبت شد.`
    });
  }

  if (guard.admin.role !== "super_admin") {
    return NextResponse.json({ ok: false, message: "بازگشایی شیفت بسته‌شده فقط برای مدیر ارشد مجاز است." }, { status: 403 });
  }
  let closedShift: any = null;
  if (input.shiftId) {
    const { data } = await supabase.from("pos_shifts").select("*").eq("id", input.shiftId).maybeSingle();
    closedShift = data;
  } else {
    const { data } = await supabase.from("pos_shifts").select("*").not("closed_at", "is", null).order("closed_at", { ascending: false }).limit(1).maybeSingle();
    closedShift = data;
  }
  if (!closedShift) return NextResponse.json({ ok: false, message: "شیفت بسته‌شده‌ای برای بازگشایی پیدا نشد." }, { status: 404 });
  const { data: openNow } = await supabase.from("pos_shifts").select("id").is("closed_at", null).maybeSingle();
  if (openNow) return NextResponse.json({ ok: false, message: "ابتدا شیفت باز فعلی را ببندید، سپس این شیفت را بازگشایی کنید." }, { status: 409 });
  const { error: reopenError } = await supabase
    .from("pos_shifts")
    .update({ closed_at: null, reopened_by: guard.admin.id, reopened_at: new Date().toISOString(), reopen_note: input.note })
    .eq("id", closedShift.id);
  if (reopenError) return NextResponse.json({ ok: false, message: "بازگشایی شیفت انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  await logAdminAction(
    guard.admin.id,
    "reopen_pos_shift",
    "pos_shift",
    String(closedShift.id),
    { closed_at: closedShift.closed_at, counted_cash: closedShift.counted_cash, note: closedShift.note ?? null },
    { closed_at: null, reopen_note: input.note },
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, shiftId: closedShift.id, message: "شیفت بسته‌شده با یادداشت مدیر ارشد بازگشایی شد." });
}
