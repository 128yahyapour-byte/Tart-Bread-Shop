import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createSession, setSessionCookie, ADMIN_COOKIE } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { logAdminAction } from "@/lib/auth/audit";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/** ورود مدیر: شمارهٔ موبایل + رمز؛ ۵ تلاش ناموفق → قفل ۱۵ دقیقه؛ ثبت در Audit Log */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "admin-login", 15, 15 * 60_000);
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

  const { data: admin } = await supabase
    .from("admin_users")
    .select("id, phone, password_hash, full_name, role, is_active, failed_login_attempts, locked_until, must_change_password")
    .eq("phone", phone)
    .maybeSingle();

  const meta = requestMeta(request);

  if (!admin) {
    await logAdminAction(null, "admin_login_failed", "admin_user", null, null, { phone }, meta);
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل یا رمز عبور نادرست است." }, { status: 401 });
  }
  if (!admin.is_active) {
    return NextResponse.json({ ok: false, message: "این حساب غیرفعال شده است." }, { status: 403 });
  }
  if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
    const minutes = Math.ceil((new Date(admin.locked_until).getTime() - Date.now()) / 60000);
    return NextResponse.json(
      { ok: false, message: `حساب موقتاً قفل شده است؛ ${minutes} دقیقه دیگر تلاش کنید.` },
      { status: 429 }
    );
  }

  const matches = await bcrypt.compare(password, admin.password_hash);
  if (!matches) {
    const attempts = (admin.failed_login_attempts ?? 0) + 1;
    const update: Record<string, unknown> = { failed_login_attempts: attempts };
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      update.locked_until = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
      update.failed_login_attempts = 0;
    }
    await supabase.from("admin_users").update(update).eq("id", admin.id);
    await logAdminAction(admin.id, "admin_login_failed", "admin_user", admin.id, null, { attempts }, meta);
    const left = MAX_FAILED_ATTEMPTS - attempts;
    return NextResponse.json(
      {
        ok: false,
        message:
          left > 0
            ? `شمارهٔ موبایل یا رمز عبور نادرست است؛ ${left} تلاش باقی مانده.`
            : `حساب به‌مدت ${LOCK_MINUTES} دقیقه قفل شد.`
      },
      { status: 401 }
    );
  }

  await supabase
    .from("admin_users")
    .update({ failed_login_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
    .eq("id", admin.id);

  const token = await createSession(supabase, "admin", admin.id, meta);
  await setSessionCookie(ADMIN_COOKIE, token, "admin");
  await logAdminAction(admin.id, "admin_login", "admin_user", admin.id, null, { phone: admin.phone }, meta);

  return NextResponse.json({
    ok: true,
    mustChangePassword: Boolean(admin.must_change_password),
    role: admin.role
  });
}
