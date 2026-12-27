import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(["cancel", "return"]),
  reason: z.string().trim().min(2, "دلیل ابطال یا مرجوعی را بنویسید.").max(300)
});

/**
 * ابطال یا مرجوعی فروش حضوری با دلیل. فروش روزهای گذشته یا شیفت بسته‌شده
 * فقط با نقش مدیر ارشد قابل ابطال است.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff", "pos.void");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, source, created_at, pos_shift_id, status, total")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.source !== "pos") {
    return NextResponse.json({ ok: false, message: "فروش حضوری موردنظر پیدا نشد." }, { status: 404 });
  }

  const isToday = new Date(order.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }) === tehranToday();
  let shiftClosed = false;
  if (order.pos_shift_id) {
    const { data: shift } = await supabase.from("pos_shifts").select("closed_at").eq("id", order.pos_shift_id).maybeSingle();
    shiftClosed = Boolean(shift?.closed_at);
  }
  if ((!isToday || shiftClosed) && guard.admin.role !== "super_admin") {
    return NextResponse.json(
      { ok: false, message: "ابطال فروش روزهای گذشته یا شیفت بسته‌شده فقط با مدیر ارشد ممکن است." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase.rpc("void_pos_sale", {
    p_order_id: order.id,
    p_admin_id: guard.admin.id,
    p_reason: parsed.data.reason,
    p_kind: parsed.data.kind
  });
  if (error) {
    return NextResponse.json({ ok: false, message: "ثبت ابطال یا مرجوعی انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }
  const result = (data ?? {}) as { ok?: boolean; message?: string; status?: string; refundedAmount?: number; orderNumber?: string };
  if (!result.ok) return NextResponse.json({ ok: false, message: result.message ?? "ثبت ابطال یا مرجوعی انجام نشد." }, { status: 400 });

  await logAdminAction(
    guard.admin.id,
    parsed.data.kind === "return" ? "pos_return_sale" : "pos_void_sale",
    "order",
    order.id,
    { status: order.status, total: order.total },
    { status: result.status, reason: parsed.data.reason, refunded_amount: result.refundedAmount },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: parsed.data.kind === "return"
      ? `مرجوعی فروش «${order.order_number}» ثبت شد و مبلغ ${Number(result.refundedAmount ?? 0).toLocaleString("fa-IR")} تومان باید به مشتری برگردد.`
      : `فروش «${order.order_number}» ابطال شد و موجودی نان‌ها برگشت.`
  });
}
