import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { syncSmsOptOuts } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

/** فهرست پیامک‌های دریافتی ذخیره‌شده (جدیدترین اول) */
export async function GET() {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data, error } = await supabase
    .from("sms_inbox")
    .select("id, sender_phone, body, action, received_at")
    .order("received_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ ok: false, message: "خواندن پیامک‌های دریافتی انجام نشد." }, { status: 500 });
  return NextResponse.json({ ok: true, rows: data ?? [] });
}

/** همگام‌سازی دستی صندوق دریافتی و اعمال «۱۱» (انصراف) و «۱۲» (فعال‌سازی مجدد) */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const result = await syncSmsOptOuts();
  await logAdminAction(
    guard.admin.id,
    "sms_inbox_sync",
    "sms_inbox",
    null,
    null,
    { stored: result.stored, optedOut: result.optedOut, optedIn: result.optedIn },
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, message: result.message, stored: result.stored, optedOut: result.optedOut, optedIn: result.optedIn });
}
