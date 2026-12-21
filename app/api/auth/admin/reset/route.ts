import { NextResponse } from "next/server";
import { createOtp } from "@/lib/auth/otp";
import { sendSms, allowDevOtp } from "@/lib/auth/sms";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { zodFirstError, phoneSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** گام ۱ بازیابی رمز مدیر: ارسال کد پیامکی به شمارهٔ ثبت‌شده */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "admin-password-reset", 6, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد درخواست بازیابی زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const parsed = phoneSchema.safeParse(body?.phone);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const phone = parsed.data;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });
  }
  const { data: admin } = await supabase
    .from("admin_users")
    .select("id, is_active")
    .eq("phone", phone)
    .maybeSingle();
  if (!admin) {
    return NextResponse.json({ ok: false, message: "حساب مدیری با این شمارهٔ موبایل پیدا نشد." }, { status: 404 });
  }
  if (!admin.is_active) {
    return NextResponse.json({ ok: false, message: "این حساب غیرفعال شده است." }, { status: 403 });
  }

  const result = await createOtp(phone, "admin_reset_password");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
  }
  const code = result.message;
  const smsResult = await sendSms(phone, `کد بازیابی رمز پنل مدیریت نان تارت: ${code}\nاعتبار: ۲ دقیقه`);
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
