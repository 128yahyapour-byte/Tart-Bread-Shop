import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { isCashDrawerDate } from "@/lib/cash-drawer";
import { formatJalali } from "@/lib/jalali";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isCashDrawerDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  note: z
    .string()
    .trim()
    .min(2, "برای بازگشایی حساب روز، یادداشت بنویسید.")
    .max(1000, "یادداشت بیش از حد طولانی است.")
});

/** بازگشایی حساب بسته‌شدهٔ روز توسط مدیر ارشد، همراه با یادداشت */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { date, note } = parsed.data;

  const { data: before, error: readError } = await supabase
    .from("daily_cash_closes")
    .select(
      "id, close_date, counted_cash, expected_cash, difference, note, closed_by, closed_at, reopened_by, reopened_at, reopen_note"
    )
    .eq("close_date", date)
    .maybeSingle();
  if (readError) {
    return NextResponse.json(
      { ok: false, message: "وضعیت بسته‌بودن این روز خوانده نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
  if (!before || before.reopened_at) {
    return NextResponse.json({ ok: false, message: "این روز بسته نیست." }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("daily_cash_closes")
    .update({ reopened_by: guard.admin.id, reopened_at: now, reopen_note: note })
    .eq("id", before.id)
    .is("reopened_at", null)
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    return NextResponse.json(
      { ok: false, message: "بازگشایی حساب روز ذخیره نشد؛ وضعیت روز تغییر کرده است؛ صفحه را تازه کنید." },
      { status: 409 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    "reopen_cash_drawer",
    "cash_drawer",
    before.id,
    { reopened_at: null, close_date: date, counted_cash: before.counted_cash, expected_cash: before.expected_cash, difference: before.difference },
    { reopened_at: now, reopen_note: note },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: `حساب روز «${formatJalali(`${date}T12:00:00+03:30`, true)}» بازگشایی شد.`
  });
}
