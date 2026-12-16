import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { normalizePhone, verifyOtp } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { revokeAllSessions } from "@/lib/auth/session";
import { zodFirstError, phoneSchema, otpSchema, customerPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** گام ۲ بازیابی رمز: تأیید کد و رمز جدید؛ همهٔ سشن‌ها باطل می‌شوند */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "password-reset-confirm", 10, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد تلاش‌های بازیابی زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const phoneParsed = phoneSchema.safeParse(body?.phone);
  const codeParsed = otpSchema.safeParse(body?.code);
  const passwordParsed = customerPasswordSchema.safeParse(body?.password);
  if (!phoneParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(phoneParsed.error) }, { status: 400 });
  if (!codeParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(codeParsed.error) }, { status: 400 });
  if (!passwordParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(passwordParsed.error) }, { status: 400 });

  const phone = phoneParsed.data;
  const verified = await verifyOtp(phone, "reset_password", codeParsed.data);
  if (!verified.ok) return NextResponse.json({ ok: false, message: verified.message }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });

  const { data: customer } = await supabase
    .from("customers")
    .select("id")
    .eq("phone", phone)
    .maybeSingle();
  if (!customer) return NextResponse.json({ ok: false, message: "حسابی با این شماره پیدا نشد." }, { status: 404 });

  const hash = await bcrypt.hash(passwordParsed.data, 12);
  const { error: updateError } = await supabase
    .from("customers")
    .update({ password_hash: hash })
    .eq("id", customer.id);
  if (updateError) return NextResponse.json({ ok: false, message: "تغییر رمز ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });

  await revokeAllSessions(supabase, "customer", customer.id);
  return NextResponse.json({ ok: true, message: "رمز عبور تغییر کرد؛ با رمز جدید وارد شوید." });
}
