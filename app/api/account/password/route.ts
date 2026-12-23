import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCustomerSession, revokeAllSessions } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { zodFirstError, customerPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** تنظیم/تغییر رمز عبور مشتری؛ بعد از تغییر، سشن‌های دیگر باطل می‌شوند */
export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const limit = checkRateLimit(request, "customer-password-change", 5, 60 * 60_000, session.customer.id);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد تلاش برای تغییر رمز زیاد است؛ بعداً دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });

  const body = await request.json().catch(() => null);
  const newPassword = customerPasswordSchema.safeParse(String(body?.newPassword ?? ""));
  if (!newPassword.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(newPassword.error) }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: customer } = await supabase
    .from("customers")
    .select("id, password_hash")
    .eq("id", session.customer.id)
    .maybeSingle();
  if (!customer) return NextResponse.json({ ok: false, message: "حساب پیدا نشد." }, { status: 404 });

  if (customer.password_hash) {
    const matches = await bcrypt.compare(String(body?.currentPassword ?? ""), customer.password_hash);
    if (!matches) {
      return NextResponse.json({ ok: false, message: "رمز فعلی نادرست است." }, { status: 401 });
    }
  }

  const hash = await bcrypt.hash(newPassword.data, 12);
  const { error } = await supabase.from("customers").update({ password_hash: hash }).eq("id", customer.id);
  if (error) return NextResponse.json({ ok: false, message: "تغییر رمز ناموفق بود." }, { status: 500 });

  await revokeAllSessions(supabase, "customer", customer.id, session.session.id);

  /* اعلان درون‌برنامه‌ای تغییر رمز؛ خطایش نباید ذخیرهٔ رمز را خراب کند */
  try {
    await supabase.from("notifications").insert({
      user_type: "customer",
      user_id: customer.id,
      type: "security",
      title: "رمز عبور تغییر کرد",
      body: "نشست‌های دیگر بسته شدند؛ از این پس با رمز عبور تازه وارد شوید.",
      link: "/account/security",
      priority: "normal"
    });
  } catch {
    // خطای ثبت اعلان نباید تغییر رمز را متوقف کند.
  }

  return NextResponse.json({ ok: true, message: "رمز عبور ذخیره شد." });
}
