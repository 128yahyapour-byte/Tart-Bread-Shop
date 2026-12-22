import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { revokeAllSessions } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type AdminUserRouteParams = { params: { id: string } };

/** باطل‌کردن همهٔ نشست‌های فعال یک حساب مدیریت (خروج اجباری از همهٔ دستگاه‌ها) */
export async function DELETE(request: Request, { params }: AdminUserRouteParams) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: user } = await supabase
    .from("admin_users")
    .select("id, phone, full_name, is_active")
    .eq("id", params.id)
    .maybeSingle();
  if (!user) return NextResponse.json({ ok: false, message: "حساب کاربری پیدا نشد." }, { status: 404 });

  await revokeAllSessions(supabase, "admin", user.id);
  await logAdminAction(
    guard.admin.id,
    "revoke_admin_sessions",
    "admin_user",
    user.id,
    null,
    { phone: user.phone, full_name: user.full_name },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, message: `همهٔ نشست‌های فعال «${user.full_name}» باطل شد؛ باید دوباره وارد شوند.` });
}
