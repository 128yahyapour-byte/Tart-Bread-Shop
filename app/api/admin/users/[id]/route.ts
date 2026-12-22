import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { revokeAllSessions } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getAdminPermissionPreset } from "@/lib/admin-presets";

export const dynamic = "force-dynamic";

const roles = ["super_admin", "admin", "staff", "accountant"] as const;
const updateUserSchema = z.object({
  role: z.enum(roles).optional(),
  is_active: z.literal(false).optional(),
  preset_id: z.string().uuid().nullable().optional(),
  must_change_password: z.literal(true).optional()
}).strict().refine((value) => Object.keys(value).length > 0, "حداقل یک تغییر لازم است.")
  .refine((value) => !(value.is_active !== undefined && (value.role !== undefined || value.preset_id !== undefined || value.must_change_password !== undefined)), "غیرفعال‌سازی را جداگانه انجام دهید.");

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
    .select("id, phone, full_name, role, is_active, must_change_password, permissions, preset_id, created_at, last_login_at")
    .eq("id", params.id)
    .maybeSingle();
  if (readError) return NextResponse.json({ ok: false, message: "خواندن حساب کاربری ناموفق بود." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "حساب کاربری پیدا نشد." }, { status: 404 });

  const roleChanged = parsed.data.role !== undefined;
  const presetChanged = parsed.data.preset_id !== undefined;
  let presetPermissions: string[] | null = null;
  let presetName: string | null = null;
  if (parsed.data.preset_id) {
    const preset = await getAdminPermissionPreset(supabase, parsed.data.preset_id);
    if (!preset) return NextResponse.json({ ok: false, message: "پیش‌تنظیم دسترسی پیدا نشد؛ فهرست را تازه کنید." }, { status: 404 });
    presetPermissions = preset.permissions;
    presetName = preset.name;
  }

  const update: Record<string, unknown> = {};
  if (roleChanged) {
    update.role = parsed.data.role;
    /* تغییر نقش، مجوزهای دلخواه قبلی را پاک می‌کند؛ اگر پیش‌تنظیم همراه آمده باشد همان اعمال می‌شود */
    update.permissions = presetChanged ? presetPermissions : null;
    update.preset_id = presetChanged ? parsed.data.preset_id : null;
  } else if (presetChanged) {
    update.permissions = presetPermissions;
    update.preset_id = parsed.data.preset_id;
  }
  if (parsed.data.must_change_password === true) update.must_change_password = true;
  if (parsed.data.is_active === false) update.is_active = false;

  const noChange = (roleChanged && parsed.data.role === before.role && !presetChanged)
    || (parsed.data.is_active === false && !before.is_active)
    || (!roleChanged && !presetChanged && parsed.data.must_change_password !== true);
  if (noChange) {
    return NextResponse.json({ ok: true, message: "تغییری اعمال نشد.", user: before });
  }

  const removesLastSuperAdmin = before.role === "super_admin"
    && before.is_active
    && (update.role !== undefined && update.role !== "super_admin" || update.is_active === false);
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
    .select("id, phone, full_name, role, is_active, must_change_password, permissions, preset_id, created_at, last_login_at")
    .maybeSingle();
  if (updateError) return NextResponse.json({ ok: false, message: "ذخیرهٔ تغییر دسترسی ناموفق بود." }, { status: 503 });
  if (!user) return NextResponse.json({ ok: false, message: "حساب هم‌زمان تغییر کرده است؛ فهرست را تازه کنید." }, { status: 409 });

  if (update.is_active === false || parsed.data.preset_id === null) {
    await revokeAllSessions(supabase, "admin", user.id);
  }

  await logAdminAction(
    guard.admin.id,
    roleChanged ? "change_admin_role" : presetChanged ? "apply_permission_preset" : parsed.data.must_change_password === true ? "force_password_change" : "deactivate_admin_user",
    "admin_user",
    user.id,
    { phone: before.phone, full_name: before.full_name, role: before.role, is_active: before.is_active, preset_id: before.preset_id ?? null },
    { phone: user.phone, full_name: user.full_name, role: user.role, is_active: user.is_active, preset_id: presetName ? parsed.data.preset_id : null, must_change_password: update.must_change_password === true },
    requestMeta(request)
  );

  const message = roleChanged
    ? presetName ? `نقش کاربر تغییر کرد و پیش‌تنظیم «${presetName}» اعمال شد.` : "نقش کاربر تغییر کرد."
    : presetChanged
      ? presetName ? `پیش‌تنظیم دسترسی «${presetName}» روی این حساب اعمال شد.` : "پیش‌تنظیم حذف شد و مجوزها به پیش‌فرض نقش برگشت."
      : parsed.data.must_change_password === true
        ? "تغییر رمز در ورود بعدی این حساب اجباری شد."
        : "دسترسی کاربر غیرفعال شد.";

  return NextResponse.json({ ok: true, message, user });
}
