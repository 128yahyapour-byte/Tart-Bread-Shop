import { NextResponse } from "next/server";
import { normalizePhone, isValidPhone, createOtp } from "@/lib/auth/otp";
import { sendSms, allowDevOtp } from "@/lib/auth/sms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { zodFirstError, phoneSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** گام ۱ بازیابی رمز: ارسال کد بازیابی به شمارهٔ ثبت‌شده */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "password-reset", 6, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد درخواست بازیابی زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const parsed = phoneSchema.safeParse(body?.phone);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const phone = parsed.data;
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل معتبر نیست." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });
  }
  const { data: customer } = await supabase
    .from("customers")
    .select("id")
    .eq("phone", phone)
    .maybeSingle();
  if (!customer) {
    return NextResponse.json({ ok: false, message: "حسابی با این شماره پیدا نشد؛ ابتدا وارد شوید." }, { status: 404 });
  }

  const result = await createOtp(phone, "reset_password");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
  }
  const code = result.message;
  const smsResult = await sendSms(phone, `کد بازیابی رمز مجتمع نان تارت: ${code}\nاعتبار: ۲ دقیقه`);
  const sent = Boolean(smsResult.sent);

  const response: Record<string, unknown> = {
    ok: true,
    sent,
    message: sent ? "کد بازیابی پیامک شد." : "سامانهٔ پیامک متصل نیست؛ کلید پیامک‌رسان را تنظیم کنید."
  };
  if (!sent && (await allowDevOtp())) {
    response.devCode = code;
    response.message = "سامانهٔ پیامک هنوز متصل نیست؛ کد بازیابی برای تست نمایش داده می‌شود.";
  }
  return NextResponse.json(response);
}
