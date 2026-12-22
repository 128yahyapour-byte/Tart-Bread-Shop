import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  countPresetMembers,
  deleteAdminPermissionPreset,
  PresetNameTakenError,
  updateAdminPermissionPreset
} from "@/lib/admin-presets";

export const dynamic = "force-dynamic";

const updatePresetSchema = z.object({
  name: z.string().trim().min(2, "نام پیش‌تنظیم دست‌کم دو نویسه باشد.").max(80).optional(),
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.string()).optional()
});

type PresetRouteParams = { params: { id: string } };

/** ویرایش پیش‌تنظیم دسترسی؛ دسترسی همهٔ اعضایش هم‌زمان به‌روز می‌شود */
export async function PATCH(request: Request, { params }: PresetRouteParams) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = updatePresetSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات پیش‌تنظیم معتبر نیست." }, { status: 400 });
  }

  try {
    const { preset, membersUpdated } = await updateAdminPermissionPreset(supabase, params.id, parsed.data);
    await logAdminAction(
      guard.admin.id,
      "update_permission_preset",
      "setting",
      preset.id,
      null,
      { name: preset.name, permissions: preset.permissions, membersUpdated },
      requestMeta(request)
    );
    return NextResponse.json({ ok: true, message: `پیش‌تنظیم «${preset.name}» ذخیره شد؛ دسترسی ${membersUpdated} حساب هم‌زمان به‌روز شد.`, preset, membersUpdated });
  } catch (error) {
    if (error instanceof PresetNameTakenError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 409 });
    }
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "ذخیرهٔ پیش‌تنظیم ناموفق بود." }, { status: 500 });
  }
}

/** حذف پیش‌تنظیم: دسترسی اعضایش رونوشت ثابت می‌شود تا شکاف دسترسی نیفتد */
export async function DELETE(request: Request, { params }: PresetRouteParams) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const members = await countPresetMembers(supabase, params.id);
  try {
    await deleteAdminPermissionPreset(supabase, params.id);
    await logAdminAction(
      guard.admin.id,
      "delete_permission_preset",
      "setting",
      params.id,
      null,
      { membersKeptAccess: members },
      requestMeta(request)
    );
    return NextResponse.json({ ok: true, message: `پیش‌تنظیم حذف شد؛ دسترسی ${members} حساب به‌صورت ثابت حفظ شد.` });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "حذف پیش‌تنظیم ناموفق بود." }, { status: 500 });
  }
}
