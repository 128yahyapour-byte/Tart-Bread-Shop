import { NextResponse } from "next/server";
import { normalizePhone, isValidPhone, createOtp } from "@/lib/auth/otp";
import { sendSms, allowDevOtp, isSmsReady } from "@/lib/auth/sms";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { zodFirstError, phoneSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** درخواست کد ورود/بازیابی: ۶ رقم، اعتبار ۲ دقیقه، حداکثر ۳ کد در دقیقه */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "otp-request", 10, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد درخواست پیامک زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const parsed = phoneSchema.safeParse(body?.phone);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const phone = parsed.data;
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل معتبر نیست." }, { status: 400 });
  }

  const result = await createOtp(phone, "login");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
  }
  const code = result.message;
  const smsResult = await sendSms(phone, `کد ورود ${code}`, "otp", { ignoreOptOut: true });
  const sent = Boolean(smsResult.sent);
  const ready = sent || (await isSmsReady());

  const response: Record<string, unknown> = {
    ok: true,
    sent,
    message: sent
      ? "کد تأیید پیامک شد. تا ۲ دقیقه اعتبار دارد."
      : ready
        ? "ارسال پیامک انجام نشد؛ یک لحظه بعد دوباره تلاش کنید."
        : "سامانهٔ پیامک متصل نیست؛ کلید پیامک‌رسان را در تنظیمات وارد کنید."
  };
  if (!sent && (await allowDevOtp())) {
    response.devCode = code;
    response.message = "سامانهٔ پیامک هنوز متصل نیست؛ کد برای تست نمایش داده می‌شود.";
  }
  return NextResponse.json(response);
}
