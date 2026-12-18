import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSession, setSessionCookie, CUSTOMER_COOKIE } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

/** ورود اختیاری با رمز عبور (فقط شمارهٔ موبایل؛ ورود با ایمیل در سایت وجود ندارد) */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "customer-password-login", 12, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تلاش‌های ورود زیاد است؛ کمی بعد دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const phoneRaw = String(body?.phone ?? "").trim();
  const password = String(body?.password ?? "");
  if (!phoneRaw || !password) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل و رمز عبور را وارد کنید." }, { status: 400 });
  }

  const phone = normalizePhone(phoneRaw);
  if (!isValidPhone(phone)) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل معتبر نیست؛ با ۰۹ شروع شود و ۱۱ رقم باشد." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ بعداً تلاش کنید." }, { status: 503 });
  }

  const { data: customer } = await supabase
    .from("customers")
    .select("id, password_hash, is_blocked")
    .eq("phone", phone)
    .maybeSingle();

  if (!customer) {
    return NextResponse.json({ ok: false, message: "حسابی با این شمارهٔ موبایل پیدا نشد." }, { status: 401 });
  }
  if (customer.is_blocked) {
    return NextResponse.json({ ok: false, message: "حساب شما مسدود شده است؛ با مجتمع تماس بگیرید: ۰۵۱-۵۵۲۵۳۵۱۰" }, { status: 403 });
  }
  if (!customer.password_hash) {
    return NextResponse.json({ ok: false, message: "برای این حساب رمز عبوری تنظیم نشده؛ با کد پیامکی وارد شوید." }, { status: 400 });
  }

  const matches = await bcrypt.compare(password, customer.password_hash);
  if (!matches) {
    return NextResponse.json({ ok: false, message: "رمز عبور نادرست است." }, { status: 401 });
  }

  try {
    const token = await createSession(supabase, "customer", customer.id, requestMeta(request));
    await setSessionCookie(CUSTOMER_COOKIE, token, "customer");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ ok: false, message: (error as Error).message }, { status: 500 });
  }
}
