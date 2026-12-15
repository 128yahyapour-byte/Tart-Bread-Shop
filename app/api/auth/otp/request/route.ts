import { NextResponse } from "next/server";
import { normalizePhone, isValidPhone, createOtp } from "@/lib/auth/otp";
import { sendSms, allowDevOtp } from "@/lib/auth/sms";
import { zodFirstError, phoneSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** درخواست کد ورود/بازیابی: ۶ رقم، اعتبار ۲ دقیقه، حداکثر ۳ کد در دقیقه */
export async function POST(request: Request) {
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
  const sent = await sendSms(phone, `کد ورود مجتمع نان تارت: ${code}\nاعتبار: ۲ دقیقه`);

  const response: Record<string, unknown> = {
    ok: true,
    sent,
    message: sent
      ? "کد تأیید پیامک شد. تا ۲ دقیقه اعتبار دارد."
      : "سامانهٔ پیامک متصل نیست؛ کلید پیامک‌رسان را در تنظیمات وارد کنید."
  };
  if (!sent && allowDevOtp()) {
    response.devCode = code;
    response.message = "پیامک متصل نیست؛ کد فقط برای محیط توسعه نمایش داده می‌شود.";
  }
  return NextResponse.json(response);
}
