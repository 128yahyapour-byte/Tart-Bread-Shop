import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) : "";
  const { data: order } = await supabase.from("orders").select("id, receipt_status, receipt_path, payment_status, order_number").eq("id", params.id).maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (!order.receipt_path || order.receipt_status !== "pending" || order.payment_status === "paid") {
    return NextResponse.json({ ok: false, message: "رسید در انتظار بررسی برای این سفارش وجود ندارد." }, { status: 409 });
  }
  if (!note) return NextResponse.json({ ok: false, message: "دلیل رد رسید را بنویسید." }, { status: 400 });

  const { error, data: updated } = await supabase.from("orders").update({
    receipt_status: "rejected",
    receipt_review_note: note,
    receipt_reviewed_at: new Date().toISOString(),
    receipt_reviewed_by: guard.admin.id
  }).eq("id", params.id)
    .eq("payment_status", "pending")
    .eq("receipt_status", "pending")
    .eq("receipt_path", order.receipt_path)
    .select("id")
    .maybeSingle();
  if (error || !updated) return NextResponse.json({ ok: false, message: "ثبت نتیجهٔ بررسی ناموفق بود؛ وضعیت رسید هم‌زمان تغییر کرده است." }, { status: 409 });
  await logAdminAction(guard.admin.id, "reject_order_receipt", "order", params.id, { receipt_status: order.receipt_status }, { receipt_status: "rejected", note }, requestMeta(request));
  return NextResponse.json({ ok: true, message: `رسید سفارش «${order.order_number}» رد شد؛ مشتری می‌تواند رسید دیگری بارگذاری کند.` });
}
