import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { createOtp, isValidPhone, normalizePhone } from "@/lib/auth/otp";
import { allowDevOtp, sendSms } from "@/lib/auth/sms";
import { zodFirstError } from "@/lib/validation";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  phone: z
    .string({ required_error: "شمارهٔ موبایل پیک را وارد کنید.", invalid_type_error: "شمارهٔ موبایل پیک را وارد کنید." })
    .transform((value) => normalizePhone(value))
    .refine(isValidPhone, "شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود.")
});

/** درخواست کد ورود پنل پیک: کد پیامکی به شمارهٔ ثبت‌شدهٔ پیک در پنل مدیریت می‌رود */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "courier-login", 10, 15 * 60_000);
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

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: courier, error } = await supabase
    .from("delivery_persons")
    .select("id, is_active")
    .eq("phone", phone)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ ok: false, message: "بررسی فهرست پیک‌ها انجام نشد؛ کمی بعد دوباره تلاش کنید." }, { status: 503 });
  }
  if (!courier || courier.is_active === false) {
    return NextResponse.json(
      { ok: false, message: "این شماره در فهرست پیک‌های فعال ثبت نشده است؛ با دفتر مجتمع هماهنگ کنید." },
      { status: 404 }
    );
  }

  const result = await createOtp(phone, "courier_login");
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
  }
  const code = result.message;
  const smsResult = await sendSms(phone, `کد ورود پنل پیک نان تارت ${code}`, "otp", { ignoreOptOut: true });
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
