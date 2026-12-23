import { NextResponse } from "next/server";
import { z } from "zod";
import { CUSTOMER_COOKIE, clearSessionCookie, getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["revoke-one", "revoke-others"]),
  sessionId: z.string().uuid().optional()
});

const noStore = { "Cache-Control": "private, no-store" };

/**
 * خروج از یک دستگاه یا همهٔ دستگاه‌های دیگر مشتری.
 * باطل‌کردن نشست در همان جدول sessions انجام می‌شود تا کوکی آن دستگاه بی‌درنگ
 * در نخستین درخواست بی‌اعتبار شود؛ برای دستگاه فعلی کوکی هم در سرور پاک می‌شود.
 * «خروج از همهٔ دستگاه‌ها» دستگاه فعلی را باز می‌گذارد.
 */
export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "ابتدا وارد شوید." },
      { status: 401, headers: noStore }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "درخواست خروج معتبر نیست." },
      { status: 400, headers: noStore }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌داده متصل نیست." },
      { status: 503, headers: noStore }
    );
  }

  if (parsed.data.action === "revoke-others") {
    const { error } = await supabase
      .from("sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_type", "customer")
      .eq("user_id", session.customer.id)
      .is("revoked_at", null)
      .neq("id", session.session.id);
    if (error) {
      return NextResponse.json(
        { ok: false, message: "بستن نشست‌های دیگر انجام نشد؛ دوباره تلاش کنید." },
        { status: 503, headers: noStore }
      );
    }
    return NextResponse.json(
      { ok: true, message: "نشست‌های دستگاه‌های دیگر بسته شدند؛ این دستگاه همچنان وارد است." },
      { headers: noStore }
    );
  }

  const sessionId = parsed.data.sessionId;
  if (!sessionId) {
    return NextResponse.json(
      { ok: false, message: "نشست انتخاب‌شده معتبر نیست." },
      { status: 400, headers: noStore }
    );
  }

  const { data: target, error: readError } = await supabase
    .from("sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("user_type", "customer")
    .eq("user_id", session.customer.id)
    .is("revoked_at", null)
    .maybeSingle();
  if (readError) {
    return NextResponse.json(
      { ok: false, message: "خواندن نشست انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
  if (!target) {
    return NextResponse.json(
      { ok: false, message: "نشست پیدا نشد یا قبلاً بسته شده است." },
      { status: 404, headers: noStore }
    );
  }

  const { error: updateError } = await supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("user_type", "customer")
    .eq("user_id", session.customer.id)
    .is("revoked_at", null);
  if (updateError) {
    return NextResponse.json(
      { ok: false, message: "خروج از این دستگاه انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }

  const current = sessionId === session.session.id;
  if (current) await clearSessionCookie(CUSTOMER_COOKIE);
  return NextResponse.json(
    {
      ok: true,
      current,
      message: current ? "از این دستگاه خارج شدید." : "نشست این دستگاه بسته شد."
    },
    { headers: noStore }
  );
}
