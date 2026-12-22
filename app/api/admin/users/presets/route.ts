import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  countPresetMembers,
  createAdminPermissionPreset,
  listAdminPermissionPresets,
  PresetNameTakenError,
  sanitizePresetPermissions
} from "@/lib/admin-presets";

export const dynamic = "force-dynamic";

const createPresetSchema = z.object({
  name: z.string().trim().min(2, "نام پیش‌تنظیم دست‌کم دو نویسه باشد.").max(80),
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.string())
});

/** فهرست پیش‌تنظیم‌های دسترسی با شمار اعضا */
export async function GET() {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const presets = await listAdminPermissionPresets(supabase);
  const withCounts = await Promise.all(
    presets.map(async (preset) => ({ ...preset, members: await countPresetMembers(supabase, preset.id) }))
  );
  return NextResponse.json({ ok: true, presets: withCounts });
}

/** ساخت پیش‌تنظیم دسترسی تازه (فقط مدیر ارشد) */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = createPresetSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات پیش‌تنظیم معتبر نیست." }, { status: 400 });
  }

  try {
    const preset = await createAdminPermissionPreset(
      supabase,
      {
        name: parsed.data.name,
        description: parsed.data.description?.trim() || null,
        permissions: sanitizePresetPermissions(parsed.data.permissions)
      },
      guard.admin.id
    );
    await logAdminAction(
      guard.admin.id,
      "create_permission_preset",
      "setting",
      preset.id,
      null,
      { name: preset.name, permissions: preset.permissions },
      requestMeta(request)
    );
    return NextResponse.json({ ok: true, message: `پیش‌تنظیم «${preset.name}» ساخته شد.`, preset });
  } catch (error) {
    if (error instanceof PresetNameTakenError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 409 });
    }
    return NextResponse.json({ ok: false, message: error instanceof Error ? error.message : "ساخت پیش‌تنظیم ناموفق بود." }, { status: 500 });
  }
}
