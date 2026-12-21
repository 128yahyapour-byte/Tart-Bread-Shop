import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { createOtp } from "@/lib/auth/otp";
import { sendSms, allowDevOtp } from "@/lib/auth/sms";
import { zodFirstError } from "@/lib/validation";
import { isValidBakeryPhone, loadBakeries, normalizeBakeryPhone } from "@/lib/bakeries";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  phone: z
    .string({ required_error: "شمارهٔ ثبت‌شدهٔ نانوایی را وارد کنید.", invalid_type_error: "شمارهٔ ثبت‌شدهٔ نانوایی را وارد کنید." })
    .transform((value) => normalizeBakeryPhone(value))
    .refine(isValidBakeryPhone, "شمارهٔ تلفن باید ۱۱ رقم و با ۰ شروع شود.")
});

/** درخواست کد ورود پنل نانوایی: کد پیامکی به همان شمارهٔ ثبت‌شدهٔ نانوایی می‌رود */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "bakery-login", 10, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد درخواست کد زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const phone = parsed.data.phone;

  let registered = false;
  try {
    const bakeries = await loadBakeries();
    registered = bakeries.some((bakery) => bakery.phone === phone);
  } catch {
    return NextResponse.json(
      { ok: false, message: "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ کمی بعد دوباره تلاش کنید." },
      { status: 503 }
    );
  }
  if (!registered) {
    return NextResponse.json(
      { ok: false, message: "این شماره در فهرست نانوایی‌های کاشمر ثبت نشده است؛ با پنل مدیریت شمارهٔ نانوایی را بررسی کنید." },
      { status: 404 }
    );
  }

  const result = await createOtp(phone, "bakery_login");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
  }
  const code = result.message;
  const smsResult = await sendSms(phone, `کد ورود پنل نانوایی نان تارت: ${code}\nاعتبار: ۲ دقیقه`);
  const sent = Boolean(smsResult.sent);

  const response: Record<string, unknown> = {
    ok: true,
    sent,
    message: sent
      ? "کد تأیید پیامک شد. تا ۲ دقیقه اعتبار دارد."
      : "سامانهٔ پیامک متصل نیست؛ کلید پیامک‌رسان را در تنظیمات وارد کنید."
  };
  if (!sent && (await allowDevOtp())) {
    response.devCode = code;
    response.message = "سامانهٔ پیامک هنوز متصل نیست؛ کد برای تست نمایش داده می‌شود.";
  }
  return NextResponse.json(response);
}
