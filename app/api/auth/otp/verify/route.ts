import { NextResponse } from "next/server";
import { verifyOtp } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSession, setSessionCookie, CUSTOMER_COOKIE } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { zodFirstError, phoneSchema, otpSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** تأیید کد: ورود یا ثبت‌نام خودکار مشتری جدید */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "otp-verify", 20, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد تلاش برای تأیید زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const phoneParsed = phoneSchema.safeParse(body?.phone);
  const codeParsed = otpSchema.safeParse(body?.code);
  if (!phoneParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(phoneParsed.error) }, { status: 400 });
  if (!codeParsed.success) return NextResponse.json({ ok: false, message: zodFirstError(codeParsed.error) }, { status: 400 });

  const phone = phoneParsed.data;
  const verified = await verifyOtp(phone, "login", codeParsed.data);
  if (!verified.ok) {
    return NextResponse.json({ ok: false, message: verified.message }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });
  }

  const { data: existing } = await supabase
    .from("customers")
    .select("id, full_name, is_blocked, phone_verified")
    .eq("phone", phone)
    .maybeSingle();

  let customerId = existing?.id ?? null;
  let isNew = false;

  if (existing && existing.is_blocked) {
    return NextResponse.json({ ok: false, message: "حساب شما مسدود شده است؛ با مجتمع تماس بگیرید: ۰۵۱-۵۵۲۵۳۵۱۰" }, { status: 403 });
  }

  if (!customerId) {
    const name = typeof body?.name === "string" && body.name.trim().length >= 2 ? body.name.trim() : "مشتری نان تارت";
    const { data: created, error: createError } = await supabase
      .from("customers")
      .insert({ phone, full_name: name, phone_verified: true, phone_verified_at: new Date().toISOString() })
      .select("id")
      .single();
    if (createError || !created) {
      return NextResponse.json({ ok: false, message: "ساخت حساب ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });
    }
    customerId = created.id;
    isNew = true;
  } else if (!existing?.phone_verified) {
    await supabase
      .from("customers")
      .update({ phone_verified: true, phone_verified_at: new Date().toISOString() })
      .eq("id", customerId);
  }

  const meta = requestMeta(request);
  try {
    const token = await createSession(supabase, "customer", customerId, meta);
    await setSessionCookie(CUSTOMER_COOKIE, token, "customer");
    return NextResponse.json({ ok: true, isNew });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 500 });
  }
}
