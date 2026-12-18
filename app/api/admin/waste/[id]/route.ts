import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** حذف یک ردیف ضایعات اشتباه همراه با ثبت در audit log */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف ضایعات معتبر نیست." }, { status: 400 });
  }

  const { data: entry, error: readError } = await supabase
    .from("bread_waste_entries")
    .select("id, waste_date, product_id, quantity, reason, note, unit_price, recorded_by, created_at")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!entry) {
    return NextResponse.json({ ok: false, message: "این ردیف ضایعات پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { error } = await supabase.from("bread_waste_entries").delete().eq("id", entry.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "حذف ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "delete_bread_waste",
    "bread_waste_entry",
    entry.id,
    {
      waste_date: entry.waste_date,
      product_id: entry.product_id,
      quantity: entry.quantity,
      reason: entry.reason,
      note: entry.note ?? null,
      unit_price: Number(entry.unit_price) || 0,
      estimated_value: (Number(entry.quantity) || 0) * (Number(entry.unit_price) || 0)
    },
    null,
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "ردیف ضایعات حذف شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
