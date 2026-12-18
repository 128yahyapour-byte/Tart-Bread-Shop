import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** حذف یک ردیف تحویل آرد اشتباه همراه با ثبت در audit log */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف تحویل آرد معتبر نیست." }, { status: 400 });
  }

  const { data: delivery, error: readError } = await supabase
    .from("flour_deliveries")
    .select("id, delivery_date, supplier_name, sack_count, weight_per_sack, total_weight, lot_number, note, recorded_by, created_at")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!delivery) {
    return NextResponse.json({ ok: false, message: "این ردیف تحویل آرد پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { error } = await supabase.from("flour_deliveries").delete().eq("id", delivery.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "حذف ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "delete_flour_delivery",
    "flour_delivery",
    delivery.id,
    {
      delivery_date: delivery.delivery_date,
      supplier_name: delivery.supplier_name,
      sack_count: Number(delivery.sack_count) || 0,
      weight_per_sack: Number(delivery.weight_per_sack) || 0,
      total_weight:
        Math.round((Number(delivery.sack_count) || 0) * (Number(delivery.weight_per_sack) || 0) * 100) / 100,
      lot_number: delivery.lot_number,
      note: delivery.note ?? null
    },
    null,
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "ردیف تحویل آرد حذف شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
