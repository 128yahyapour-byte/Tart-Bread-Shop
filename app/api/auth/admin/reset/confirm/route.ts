import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { verifyOtp } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { revokeAllSessions } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { logAdminAction } from "@/lib/auth/audit";
import { zodFirstError, phoneSchema, otpSchema, adminPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** گام ۲ بازیابی رمز مدیر: تأیید کد پیامکی و تعیین رمز جدید؛ همهٔ نشست‌ها باطل می‌شوند */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "admin-password-reset-confirm", 10, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد تلاش‌های بازیابی زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const phoneParsed = phoneSchema.safeParse(body?.phone);
  const codeParsed = otpSchema.safeParse(body?.code);
  const passwordParsed = adminPasswordSchema.safeParse(body?.password);
  if (!phoneParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(phoneParsed.error) }, { status: 400 });
  if (!codeParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(codeParsed.error) }, { status: 400 });
  if (!passwordParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(passwordParsed.error) }, { status: 400 });

  const phone = phoneParsed.data;
  const verified = await verifyOtp(phone, "admin_reset_password", codeParsed.data);
  if (!verified.ok) return NextResponse.json({ ok: false, message: verified.message }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });

  const { data: admin } = await supabase
    .from("admin_users")
    .select("id, is_active")
    .eq("phone", phone)
    .maybeSingle();
  if (!admin) return NextResponse.json({ ok: false, message: "حساب مدیری با این شماره پیدا نشد." }, { status: 404 });
  if (!admin.is_active) return NextResponse.json({ ok: false, message: "این حساب غیرفعال شده است." }, { status: 403 });

  const hash = await bcrypt.hash(passwordParsed.data, 12);
  const { error: updateError } = await supabase
    .from("admin_users")
    .update({ password_hash: hash, must_change_password: false, failed_login_attempts: 0, locked_until: null })
    .eq("id", admin.id);
  if (updateError) return NextResponse.json({ ok: false, message: "تغییر رمز ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });

  await revokeAllSessions(supabase, "admin", admin.id);
  await logAdminAction(admin.id, "admin_password_reset", "admin_user", admin.id, null, { phone }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "رمز عبور تغییر کرد؛ با رمز جدید وارد شوید." });
}
