import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { sendSms, getSmsConfig } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

const BATCH_LIMIT = 5;

/**
 * ارسال دوبارهٔ پیامک‌های ناموفق: تازه‌ترین ردیف‌های ناموفق یا ردشده (به‌جز کد ورود که متنش پوشیده است)
 * یکی‌یکی دوباره فرستاده می‌شوند و نتیجهٔ هر ارسال مثل همیشه ردیف تازه‌ای در sms_log می‌سازد.
 */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const smsConfig = await getSmsConfig();
  if (!(smsConfig.username && smsConfig.password && smsConfig.sender)) {
    return NextResponse.json({ ok: false, message: "پیکربندی فراپیامک کامل نیست؛ نام کاربری، رمز و خط فرستنده را در کارت «اتصال و کلیدهای پیامک» تنظیم کنید." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("sms_log")
    .select("id, phone, message, template, status")
    .in("status", ["failed", "rejected"])
    .or("template.is.null,template.neq.otp")
    .order("sent_at", { ascending: false })
    .limit(BATCH_LIMIT);
  if (error) return NextResponse.json({ ok: false, message: "خواندن پیامک‌های ناموفق انجام نشد." }, { status: 500 });

  const rows = ((data ?? []) as { id: string; phone: string; message: string; template: string | null; status: string }[]).filter(
    (row) => row.phone && row.message
  );
  if (rows.length === 0) {
    return NextResponse.json({ ok: true, sent: 0, failed: 0, message: "پیامک ناموفق قابل ارسالی نیست." });
  }

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const template = typeof row.template === "string" && row.template ? row.template : "manual";
    const result = await sendSms(row.phone, row.message, template as never);
    if (result.sent) sent += 1;
    else failed += 1;
  }

  await logAdminAction(
    guard.admin.id,
    "sms_resend_failed",
    "sms_log",
    null,
    { attempted: rows.length },
    { sent, failed },
    requestMeta(request)
  );

  const message = failed === 0
    ? `${sent} پیامک ناموفق دوباره ارسال شد؛ نتیجهٔ تازه در فهرست ثبت شد.`
    : `${sent} پیامک دوباره ارسال شد و ${failed} پیامک همچنان ناموفق ماند؛ جزئیات در فهرست آمده است.`;
  return NextResponse.json({ ok: true, sent, failed, message });
}
