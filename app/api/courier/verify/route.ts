import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { isValidPhone, normalizePhone, verifyOtp } from "@/lib/auth/otp";
import { zodFirstError } from "@/lib/validation";
import { requestMeta } from "@/lib/auth/request";
import { createCourierSession, setCourierCookie } from "@/lib/courier-panel";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  phone: z
    .string({ required_error: "شمارهٔ موبایل پیک را وارد کنید.", invalid_type_error: "شمارهٔ موبایل پیک را وارد کنید." })
    .transform((value) => normalizePhone(value))
    .refine(isValidPhone, "شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود."),
  code: z
    .string({ required_error: "کد تأیید را وارد کنید.", invalid_type_error: "کد تأیید را وارد کنید." })
    .trim()
    .regex(/^\d{6}$/, "کد تأیید ۶ رقم است.")
});

/** تأیید کد پیامکی و ساخت نشست پیک محدود به سفارش‌های همان پیک */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "courier-verify", 20, 15 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تلاش‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { phone, code } = parsed.data;

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ کمی بعد دوباره تلاش کنید." }, { status: 503 });

  const { data: courier, error } = await supabase
    .from("delivery_persons")
    .select("id, is_active")
    .eq("phone", phone)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ ok: false, message: "بررسی فهرست پیک‌ها انجام نشد؛ کمی بعد دوباره تلاش کنید." }, { status: 503 });
  }
  if (!courier) {
    return NextResponse.json({ ok: false, message: "این شماره در فهرست پیک‌ها ثبت نشده است." }, { status: 404 });
  }
  if (courier.is_active === false) {
    return NextResponse.json({ ok: false, message: "حساب این پیک غیرفعال است؛ با دفتر مجتمع هماهنگ کنید." }, { status: 403 });
  }

  const result = await verifyOtp(phone, "courier_login", code);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 401 });
  }

  try {
    const token = await createCourierSession(supabase, String(courier.id), requestMeta(request));
    await setCourierCookie(token);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ساخت نشست ناموفق بود؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, message: "خوش آمدید؛ پنل پیک باز شد." });
}
