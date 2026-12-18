import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { tehranToday } from "@/lib/admin/tehran";
import { faNumber } from "@/lib/money";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

const bodySchema = z.object({ action: z.enum(["pause", "resume", "cancel"]) });

/** توقف، ادامه یا لغو سفارش هفتگی عمده؛ فقط روی سفارش خود خریدار */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const limit = checkRateLimit(request, "b2b-weekly-action", 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تغییرهای سفارش هفتگی زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای مدیریت سفارش هفتگی عمده ابتدا وارد حساب خود شوید." }, { status: 401, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 400, headers: noStore });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) return NextResponse.json({ ok: false, message: "سفارش هفتگی پیدا نشد." }, { status: 404, headers: noStore });

  const { data: order, error } = await supabase
    .from("b2b_weekly_orders")
    .select("id, customer_id, status")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: "خواندن سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  if (!order || order.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "سفارش هفتگی پیدا نشد." }, { status: 404, headers: noStore });
  }

  const action = parsed.data.action;
  const now = new Date().toISOString();

  if (action === "pause") {
    if (order.status !== "active") {
      return NextResponse.json({ ok: false, message: "این سفارش هفتگی فعال نیست؛ فقط سفارش فعال موقتاً متوقف می‌شود." }, { status: 409, headers: noStore });
    }
    const { error: updateError } = await supabase
      .from("b2b_weekly_orders")
      .update({ status: "paused", paused_at: now })
      .eq("id", order.id)
      .eq("status", "active");
    if (updateError) return NextResponse.json({ ok: false, message: "توقف سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
    const { error: draftError } = await supabase
      .from("b2b_weekly_order_drafts")
      .delete()
      .eq("weekly_order_id", order.id)
      .eq("status", "pending");
    if (draftError) {
      await supabase.from("b2b_weekly_orders").update({ status: "active", paused_at: null }).eq("id", order.id);
      return NextResponse.json({ ok: false, message: "توقف سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
    }
    return NextResponse.json(
      { ok: true, message: "سفارش هفتگی عمده موقتاً متوقف شد؛ تا وقتی «ادامه» را بزنید پیش‌نویس تازه‌ای ساخته نمی‌شود." },
      { headers: noStore }
    );
  }

  if (action === "resume") {
    if (order.status !== "paused") {
      return NextResponse.json({ ok: false, message: "این سفارش هفتگی متوقف نیست تا ادامه داده شود." }, { status: 409, headers: noStore });
    }
    const { error: updateError } = await supabase
      .from("b2b_weekly_orders")
      .update({ status: "active", paused_at: null })
      .eq("id", order.id)
      .eq("status", "paused");
    if (updateError) return NextResponse.json({ ok: false, message: "ادامهٔ سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
    const { data: created, error: syncError } = await supabase.rpc("sync_b2b_weekly_order_drafts", {
      p_weekly_order_id: order.id,
      p_from: tehranToday()
    });
    if (syncError) {
      await supabase.from("b2b_weekly_orders").update({ status: "paused" }).eq("id", order.id);
      return NextResponse.json({ ok: false, message: "ادامهٔ سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
    }
    return NextResponse.json(
      {
        ok: true,
        draftsCreated: Number(created ?? 0),
        message: `سفارش هفتگی عمده دوباره فعال شد؛ ${faNumber(Number(created ?? 0))} پیش‌نویس روزهای آینده ساخته شد.`
      },
      { headers: noStore }
    );
  }

  if (order.status === "cancelled") {
    return NextResponse.json({ ok: false, message: "این سفارش هفتگی قبلاً لغو شده است." }, { status: 409, headers: noStore });
  }
  const { error: updateError } = await supabase
    .from("b2b_weekly_orders")
    .update({ status: "cancelled", cancelled_at: now })
    .eq("id", order.id);
  if (updateError) return NextResponse.json({ ok: false, message: "لغو سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  await supabase
    .from("b2b_weekly_order_drafts")
    .update({ status: "cancelled" })
    .eq("weekly_order_id", order.id)
    .eq("status", "pending");
  return NextResponse.json(
    { ok: true, message: "سفارش هفتگی عمده لغو شد؛ پیش‌نویس‌های تأییدنشده هم لغو شدند." },
    { headers: noStore }
  );
}
