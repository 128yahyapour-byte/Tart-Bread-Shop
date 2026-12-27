import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** تأیید دریافت نقد تحویل‌شده توسط پیک در صندوق روز */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "cash_drawer.mark");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const adminNote = typeof body?.adminNote === "string" ? body.adminNote.trim().slice(0, 400) : "";

  const { data: handover } = await supabase
    .from("courier_cash_handovers")
    .select("id, courier_id, amount, counted_amount, difference, order_count, status")
    .eq("id", params.id)
    .maybeSingle();
  if (!handover) return NextResponse.json({ ok: false, message: "تحویل نقد پیک پیدا نشد." }, { status: 404 });
  if (handover.status === "confirmed") {
    return NextResponse.json({ ok: false, message: "این تحویل نقد قبلاً تأیید شده است." }, { status: 409 });
  }

  const { data: updated, error } = await supabase
    .from("courier_cash_handovers")
    .update({
      status: "confirmed",
      confirmed_at: new Date().toISOString(),
      confirmed_by: guard.admin.id,
      admin_note: adminNote || null
    })
    .eq("id", handover.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    return NextResponse.json({ ok: false, message: "تأیید تحویل نقد انجام نشد؛ دوباره تلاش کنید." }, { status: 409 });
  }

  await logAdminAction(
    guard.admin.id,
    "confirm_courier_cash_handover",
    "courier_cash_handover",
    String(handover.id),
    { status: "pending" },
    { status: "confirmed", amount: handover.amount, counted_amount: handover.counted_amount, difference: handover.difference, admin_note: adminNote || null },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: `دریافت نقد ${Number(handover.order_count || 0).toLocaleString("fa-IR")} سفارش پیک تأیید و تسویه شد.`
  });
}
