import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { phoneSchema } from "@/lib/validation";
import { getAdminPermissionPreset } from "@/lib/admin-presets";

export const dynamic = "force-dynamic";

const roles = ["super_admin", "admin", "staff", "accountant"] as const;
const createUserSchema = z.object({
  phone: phoneSchema,
  full_name: z.string().trim().min(2, "نام باید دست‌کم دو نویسه باشد.").max(255),
  role: z.enum(roles),
  preset_id: z.string().uuid().nullable().optional()
});

export async function POST(request: Request) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات حساب معتبر نیست." }, { status: 400 });
  }

  const phone = parsed.data.phone;
  const temporaryPassword = randomBytes(24).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const { data: user, error } = await supabase
    .from("admin_users")
    .insert({
      phone,
      email: `${phone}@admin.nantart.ir`,
      full_name: parsed.data.full_name,
      password_hash: passwordHash,
      role: parsed.data.role,
      is_active: true,
      must_change_password: true,
      created_by: guard.admin.id
    })
    .select("id, phone, full_name, role, is_active, must_change_password, permissions, created_at, last_login_at")
    .single();

  if (error || !user) {
    const status = error?.code === "23505" ? 409 : 500;
    const message = status === 409 ? "حسابی با این شمارهٔ موبایل وجود دارد." : "ساخت حساب کاربری ناموفق بود.";
    return NextResponse.json({ ok: false, message }, { status });
  }

  /* اگر پیش‌تنظیم دسترسی انتخاب شده باشد، مجوزهای دقیق همان پیش‌تنظیم اعمال می‌شود */
  let finalUser = user;
  let presetName: string | null = null;
  if (parsed.data.preset_id) {
    const preset = await getAdminPermissionPreset(supabase, parsed.data.preset_id);
    if (preset) {
      const { data: updated } = await supabase
        .from("admin_users")
        .update({ permissions: preset.permissions, preset_id: preset.id })
        .eq("id", user.id)
        .select("id, phone, full_name, role, is_active, must_change_password, permissions, created_at, last_login_at")
        .single();
      if (updated) finalUser = updated;
      presetName = preset.name;
    }
  }

  await logAdminAction(
    guard.admin.id,
    "create_admin_user",
    "admin_user",
    finalUser.id,
    null,
    { phone, full_name: finalUser.full_name, role: finalUser.role, is_active: finalUser.is_active, preset_id: presetName ? parsed.data.preset_id : null },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: presetName ? `حساب ساخته شد و پیش‌تنظیم دسترسی «${presetName}» روی آن اعمال شد.` : "حساب ساخته شد. رمز موقت فقط همین‌بار نمایش داده می‌شود.", user: finalUser, temporaryPassword },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
