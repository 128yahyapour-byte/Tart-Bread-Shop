import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { isCashDrawerDate, isCashDrawerClosed, loadCashDrawerData } from "@/lib/cash-drawer";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isCashDrawerDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  countedCash: z
    .number({ invalid_type_error: "مبلغ نقد شمرده‌شده باید عدد باشد." })
    .int("مبلغ نقد شمرده‌شده باید عدد صحیح باشد.")
    .min(0, "مبلغ نقد شمرده‌شده نمی‌تواند منفی باشد.")
    .max(9_000_000_000_000_000, "مبلغ نقد شمرده‌شده بیش از حد بزرگ است."),
  note: z.string().trim().max(1000, "یادداشت بیش از حد طولانی است.").optional().default("")
});

/** بستن حساب یک روز تهران؛ مبلغ مورد انتظار دوباره روی سرور حساب می‌شود. */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { date, countedCash, note } = parsed.data;

  let data;
  try {
    data = await loadCashDrawerData(supabase, date);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن صندوق روز انجام نشد." },
      { status: 503 }
    );
  }

  if (isCashDrawerClosed(data.close)) {
    return NextResponse.json(
      { ok: false, message: "حساب این روز قبلاً بسته شده است؛ فقط مدیر ارشد می‌تواند آن را بازگشایی کند." },
      { status: 409 }
    );
  }

  const expectedCash = data.summary.cashReceived;
  const difference = countedCash - expectedCash;
  const now = new Date().toISOString();
  const values = {
    close_date: date,
    counted_cash: countedCash,
    expected_cash: expectedCash,
    difference,
    note: note || null,
    closed_by: guard.admin.id,
    closed_at: now,
    reopened_by: null,
    reopened_at: null,
    reopen_note: null
  };

  let rowId: string | null = null;
  if (data.close) {
    const { data: updated, error } = await supabase
      .from("daily_cash_closes")
      .update(values)
      .eq("id", data.close.id)
      .select("id")
      .maybeSingle();
    if (error || !updated) {
      return NextResponse.json(
        { ok: false, message: "بستن حساب این روز ذخیره نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
        { status: 409 }
      );
    }
    rowId = updated.id;
  } else {
    const { data: inserted, error } = await supabase
      .from("daily_cash_closes")
      .insert(values)
      .select("id")
      .maybeSingle();
    if (error || !inserted) {
      return NextResponse.json(
        { ok: false, message: "بستن حساب این روز ذخیره نشد؛ ممکن است هم‌زمان بسته شده باشد. صفحه را تازه کنید." },
        { status: 409 }
      );
    }
    rowId = inserted.id;
  }

  await logAdminAction(
    guard.admin.id,
    "close_cash_drawer",
    "cash_drawer",
    rowId,
    data.close ? { ...data.close } : null,
    { ...values },
    requestMeta(request)
  );

  const dateLabel = formatJalali(`${date}T12:00:00+03:30`, true);
  const differenceText =
    difference === 0
      ? "بدون اختلاف"
      : difference > 0
        ? `${formatToman(difference, false)} تومان اضافه`
        : `${formatToman(Math.abs(difference), false)} تومان کمبود`;
  return NextResponse.json({
    ok: true,
    message: `حساب روز «${dateLabel}» بسته شد؛ ${differenceText}.`
  });
}
