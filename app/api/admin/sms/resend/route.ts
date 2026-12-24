import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { sendSms, getSmsConfig } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ id: z.string().uuid() });

/** ارسال دوبارهٔ یک پیامک ناموفق یا ردشده؛ نتیجهٔ تازه به‌عنوان ردیف جدید در sms_log ثبت می‌شود */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const smsConfig = await getSmsConfig();
  if (!(smsConfig.username && smsConfig.password && smsConfig.sender)) {
    return NextResponse.json({ ok: false, message: "پیکربندی فراپیامک کامل نیست؛ نام کاربری، رمز و خط فرستنده را در کارت «اتصال و کلیدهای پیامک» تنظیم کنید." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "شناسهٔ پیامک نامعتبر است." }, { status: 400 });

  const { data: row } = await supabase
    .from("sms_log")
    .select("id, phone, message, template, status")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) return NextResponse.json({ ok: false, message: "ردیف پیامک پیدا نشد." }, { status: 404 });
  if (row.status === "sent") {
    return NextResponse.json({ ok: false, message: "این پیامک قبلاً با موفقیت ارسال شده است." }, { status: 409 });
  }
  const template = typeof row.template === "string" ? row.template : "manual";
  if (template === "otp") {
    /* متن ردیف‌های کد ورود در گزارش پوشیده ذخیره می‌شود؛ ارسال دوبارهٔ همان متن بی‌معنی است */
    return NextResponse.json({ ok: false, message: "کد ورود پیامکی تاریخ گذشته است؛ مشتری باید کد تازه بگیرد." }, { status: 409 });
  }

  const result = await sendSms(row.phone, row.message, template as never);
  await logAdminAction(
    guard.admin.id,
    "sms_resend",
    "sms_log",
    row.id,
    { status: row.status },
    { resent: result.sent, provider_ref: result.providerRef ?? null },
    requestMeta(request)
  );

  if (!result.sent) {
    return NextResponse.json({ ok: false, message: "ارسال دوباره ناموفق بود؛ نتیجه در «پیامک‌های ارسالی» ثبت شد." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, message: "پیامک دوباره ارسال شد؛ نتیجهٔ تازه در فهرست ثبت شد.", providerRef: result.providerRef });
}
