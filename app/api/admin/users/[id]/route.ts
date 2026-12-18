import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { revokeAllSessions } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const roles = ["super_admin", "admin", "staff", "accountant"] as const;
const updateUserSchema = z.object({
  role: z.enum(roles).optional(),
  is_active: z.literal(false).optional()
}).strict().refine((value) => (value.role !== undefined) !== (value.is_active !== undefined));

type AdminUserRouteParams = { params: { id: string } };

export async function PATCH(request: Request, { params }: AdminUserRouteParams) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;

  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "درخواست تغییر نقش یا غیرفعال‌سازی معتبر نیست." }, { status: 400 });
  }

  if (params.id === guard.admin.id) {
    return NextResponse.json({ ok: false, message: "حساب جاری را نمی‌توان از این صفحه تغییر نقش داد یا غیرفعال کرد." }, { status: 409 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before, error: readError } = await supabase
    .from("admin_users")
    .select("id, phone, full_name, role, is_active, must_change_password, permissions, created_at, last_login_at")
    .eq("id", params.id)
    .maybeSingle();
  if (readError) return NextResponse.json({ ok: false, message: "خواندن حساب کاربری ناموفق بود." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "حساب کاربری پیدا نشد." }, { status: 404 });

  const roleChanged = parsed.data.role !== undefined;
  const update: { role?: (typeof roles)[number]; is_active?: boolean; permissions?: null } = roleChanged
    ? { role: parsed.data.role, permissions: null }
    : { is_active: false };
  if ((roleChanged && parsed.data.role === before.role) || (parsed.data.is_active === false && !before.is_active)) {
    return NextResponse.json({ ok: true, message: "تغییری اعمال نشد.", user: before });
  }

  const removesLastSuperAdmin = before.role === "super_admin"
    && before.is_active
    && (update.role !== "super_admin" || update.is_active === false);
  if (removesLastSuperAdmin) {
    const { count, error: countError } = await supabase
      .from("admin_users")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin")
      .eq("is_active", true);
    if (countError) return NextResponse.json({ ok: false, message: "بررسی مدیران ارشد ناموفق بود." }, { status: 503 });
    if ((count ?? 0) <= 1) {
      return NextResponse.json({ ok: false, message: "حداقل یک مدیر ارشد فعال باید باقی بماند." }, { status: 409 });
    }
  }

  const { data: user, error: updateError } = await supabase
    .from("admin_users")
    .update(update)
    .eq("id", params.id)
    .eq("role", before.role)
    .eq("is_active", before.is_active)
    .select("id, phone, full_name, role, is_active, must_change_password, permissions, created_at, last_login_at")
    .maybeSingle();
  if (updateError) return NextResponse.json({ ok: false, message: "ذخیرهٔ تغییر دسترسی ناموفق بود." }, { status: 503 });
  if (!user) return NextResponse.json({ ok: false, message: "حساب هم‌زمان تغییر کرده است؛ فهرست را تازه کنید." }, { status: 409 });

  if (update.is_active === false) {
    await revokeAllSessions(supabase, "admin", user.id);
  }

  await logAdminAction(
    guard.admin.id,
    roleChanged ? "change_admin_role" : "deactivate_admin_user",
    "admin_user",
    user.id,
    { phone: before.phone, full_name: before.full_name, role: before.role, is_active: before.is_active },
    { phone: user.phone, full_name: user.full_name, role: user.role, is_active: user.is_active },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: roleChanged ? "نقش کاربر تغییر کرد." : "دسترسی کاربر غیرفعال شد.",
    user
  });
}
