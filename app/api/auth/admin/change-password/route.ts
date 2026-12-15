import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getAdminSession, revokeAllSessions, ADMIN_COOKIE } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { logAdminAction } from "@/lib/auth/audit";
import { zodFirstError, adminPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** تغییر رمز مدیر (اجباری در اولین ورود یا اختیاری): تأیید رمز فعلی + سیاست قوی */
export async function POST(request: Request) {
  const session = await getAdminSession(true);
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل شوید." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const currentPassword = String(body?.currentPassword ?? "");
  const parsed = adminPasswordSchema.safeParse(String(body?.newPassword ?? ""));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: admin } = await supabase
    .from("admin_users")
    .select("id, password_hash")
    .eq("id", session.admin.id)
    .maybeSingle();
  if (!admin) return NextResponse.json({ ok: false, message: "حساب پیدا نشد." }, { status: 404 });

  const matches = await bcrypt.compare(currentPassword, admin.password_hash);
  if (!matches) {
    return NextResponse.json({ ok: false, message: "رمز فعلی نادرست است." }, { status: 401 });
  }

  const hash = await bcrypt.hash(parsed.data, 12);
  const { error } = await supabase
    .from("admin_users")
    .update({ password_hash: hash, must_change_password: false })
    .eq("id", admin.id);
  if (error) return NextResponse.json({ ok: false, message: "تغییر رمز ناموفق بود." }, { status: 500 });

  // همهٔ سشن‌های دیگر باطل می‌شوند؛ سشن فعلی زنده می‌ماند
  await revokeAllSessions(supabase, "admin", admin.id, session.sessionId);
  await logAdminAction(
    admin.id,
    "admin_password_change",
    "admin_user",
    admin.id,
    null,
    { changedAt: new Date().toISOString() },
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, message: "رمز عبور با موفقیت تغییر کرد." });
}
