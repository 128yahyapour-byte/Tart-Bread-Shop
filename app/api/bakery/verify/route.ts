import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { verifyOtp } from "@/lib/auth/otp";
import { zodFirstError } from "@/lib/validation";
import { isValidBakeryPhone, loadBakeries, normalizeBakeryPhone } from "@/lib/bakeries";
import { requestMeta } from "@/lib/auth/request";
import { createBakerySession, setBakeryCookie } from "@/lib/bakery-panel";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  phone: z
    .string({ required_error: "شمارهٔ ثبت‌شدهٔ نانوایی را وارد کنید.", invalid_type_error: "شمارهٔ ثبت‌شدهٔ نانوایی را وارد کنید." })
    .transform((value) => normalizeBakeryPhone(value))
    .refine(isValidBakeryPhone, "شمارهٔ تلفن باید ۱۱ رقم و با ۰ شروع شود."),
  code: z
    .string({ required_error: "کد تأیید را وارد کنید.", invalid_type_error: "کد تأیید را وارد کنید." })
    .trim()
    .regex(/^\d{6}$/, "کد تأیید ۶ رقم است.")
});

/** تأیید کد پیامکی و ساخت نشست نانوایی محدود به همان نانوایی */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "bakery-verify", 20, 15 * 60_000);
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

  let bakery;
  try {
    const bakeries = await loadBakeries();
    bakery = bakeries.find((item) => item.phone === phone);
  } catch {
    return NextResponse.json(
      { ok: false, message: "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ کمی بعد دوباره تلاش کنید." },
      { status: 503 }
    );
  }
  if (!bakery) {
    return NextResponse.json(
      { ok: false, message: "این شماره در فهرست نانوایی‌های کاشمر ثبت نشده است." },
      { status: 404 }
    );
  }

  const result = await verifyOtp(phone, "bakery_login", code);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 401 });
  }

  try {
    const client = getSupabaseAdmin();
    if (!client) throw new Error("پایگاه‌داده متصل نیست؛ کمی بعد دوباره تلاش کنید.");
    const token = await createBakerySession(client, bakery.slug, requestMeta(request));
    await setBakeryCookie(token);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ساخت نشست ناموفق بود؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, message: "خوش آمدید؛ پنل نانوایی باز شد." });
}
