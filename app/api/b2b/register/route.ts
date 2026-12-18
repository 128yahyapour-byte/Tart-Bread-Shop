import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSession, setSessionCookie, CUSTOMER_COOKIE } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { verifyOtp } from "@/lib/auth/otp";
import { phoneSchema, otpSchema, zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  businessName: z
    .string({ required_error: "نام کسب‌وکار را وارد کنید.", invalid_type_error: "نام کسب‌وکار را وارد کنید." })
    .trim()
    .min(2, "نام کسب‌وکار را وارد کنید.")
    .max(160, "نام کسب‌وکار طولانی است."),
  businessType: z
    .string({ required_error: "نوع کسب‌وکار را وارد کنید.", invalid_type_error: "نوع کسب‌وکار را وارد کنید." })
    .trim()
    .min(2, "نوع کسب‌وکار را وارد کنید.")
    .max(80, "نوع کسب‌وکار طولانی است."),
  licenseNumber: z
    .string({ required_error: "شمارهٔ مجوز را وارد کنید.", invalid_type_error: "شمارهٔ مجوز را وارد کنید." })
    .trim()
    .min(2, "شمارهٔ مجوز را وارد کنید.")
    .max(60, "شمارهٔ مجوز طولانی است."),
  phone: phoneSchema,
  address: z
    .string({ required_error: "نشانی کسب‌وکار را وارد کنید.", invalid_type_error: "نشانی کسب‌وکار را وارد کنید." })
    .trim()
    .min(10, "نشانی کسب‌وکار را کامل‌تر بنویسید.")
    .max(500, "نشانی کسب‌وکار طولانی است."),
  code: otpSchema
});

/** ثبت‌نام خریدار عمده با تأیید کد پیامکی و ورود خودکار */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "b2b-register", 10, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تلاش‌های ثبت‌نام زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: zodFirstError(parsed.error) },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  const input = parsed.data;
  const phone = input.phone;

  const verified = await verifyOtp(phone, "login", input.code);
  if (!verified.ok) {
    return NextResponse.json(
      { ok: false, message: verified.message },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });
  }

  const { data: existing, error: existingError } = await supabase
    .from("customers")
    .select("id, full_name, is_blocked, phone_verified")
    .eq("phone", phone)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json(
      { ok: false, message: "بررسی حساب انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (existing?.is_blocked) {
    return NextResponse.json(
      { ok: false, message: "حساب شما مسدود شده است؛ با مجتمع تماس بگیرید: ۰۵۱-۵۵۲۵۳۵۱۰" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let customerId = existing?.id ?? null;
  if (!customerId) {
    const { data: created, error: createError } = await supabase
      .from("customers")
      .insert({
        phone,
        full_name: input.businessName,
        phone_verified: true,
        phone_verified_at: new Date().toISOString()
      })
      .select("id")
      .single();
    if (createError || !created) {
      return NextResponse.json(
        { ok: false, message: "ساخت حساب ناموفق بود؛ دوباره تلاش کنید." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
    customerId = created.id;
  } else {
    const customerUpdate: Record<string, unknown> = {};
    if (!existing?.phone_verified) {
      customerUpdate.phone_verified = true;
      customerUpdate.phone_verified_at = new Date().toISOString();
    }
    if (!existing?.full_name || existing.full_name === "مشتری نان تارت") {
      customerUpdate.full_name = input.businessName;
    }
    if (Object.keys(customerUpdate).length) {
      await supabase.from("customers").update(customerUpdate).eq("id", customerId);
    }
  }

  const { data: existingBuyer, error: buyerError } = await supabase
    .from("b2b_buyers")
    .select("id, status")
    .eq("customer_id", customerId)
    .maybeSingle();
  if (buyerError) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌دادهٔ خرید عمده آماده نیست؛ کمی بعد دوباره تلاش کنید." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const buyerFields = {
    business_name: input.businessName,
    business_type: input.businessType,
    license_number: input.licenseNumber,
    phone,
    address: input.address
  };

  let buyerStatus: string;
  if (existingBuyer) {
    buyerStatus = existingBuyer.status;
    const { error: updateError } = await supabase.from("b2b_buyers").update(buyerFields).eq("id", existingBuyer.id);
    if (updateError) {
      return NextResponse.json(
        { ok: false, message: "ذخیرهٔ اطلاعات خریدار عمده انجام نشد؛ دوباره تلاش کنید." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
  } else {
    buyerStatus = "approved";
    const { error: insertError } = await supabase.from("b2b_buyers").insert({
      customer_id: customerId,
      ...buyerFields,
      status: buyerStatus
    });
    if (insertError) {
      return NextResponse.json(
        { ok: false, message: "ثبت حساب خریدار عمده انجام نشد؛ دوباره تلاش کنید." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const message =
    buyerStatus === "approved"
      ? "حساب خریدار عمده آماده است؛ سبد عمده‌فروشی فعال شد."
      : buyerStatus === "pending"
        ? "ثبت‌نام انجام شد؛ پس از تأیید، سبد عمده‌فروشی فعال می‌شود."
        : "اطلاعات ذخیره شد؛ حساب خریدار عمدهٔ شما رد شده است.";

  try {
    const token = await createSession(supabase, "customer", customerId, requestMeta(request));
    await setSessionCookie(CUSTOMER_COOKIE, token, "customer");
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: (error as Error).message || "ورود خودکار انجام نشد؛ دوباره وارد شوید." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { ok: true, status: buyerStatus, message },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
