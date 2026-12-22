import type { DbClient } from "@/lib/db-client";
import { ALL_PERMISSION_KEYS } from "@/lib/auth/permissions";

/** پیش‌تنظیم دسترسی: مجموعهٔ نام‌داری از مجوزهای دقیق پنل که روی حساب‌ها اعمال می‌شود */
export interface AdminPermissionPreset {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** فقط کلیدهای معتبر پنل می‌مانند و تکرارها حذف می‌شوند */
export function sanitizePresetPermissions(keys: unknown): string[] {
  if (!Array.isArray(keys)) return [];
  const valid = keys.filter((key): key is string => typeof key === "string" && ALL_PERMISSION_KEYS.includes(key));
  return [...new Set(valid)];
}

function mapPreset(row: Record<string, unknown>): AdminPermissionPreset {
  const raw = row.permissions;
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    description: row.description === null || row.description === undefined ? null : String(row.description),
    permissions: sanitizePresetPermissions(raw),
    created_by: row.created_by === null || row.created_by === undefined ? null : String(row.created_by),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? "")
  };
}

export async function listAdminPermissionPresets(supabase: DbClient): Promise<AdminPermissionPreset[]> {
  const { data, error } = await supabase.from("admin_permission_presets").select("*").order("name");
  if (error) throw new Error("خواندن پیش‌تنظیم‌های دسترسی انجام نشد.");
  return (data ?? []).map(mapPreset);
}

export async function getAdminPermissionPreset(supabase: DbClient, id: string): Promise<AdminPermissionPreset | null> {
  const { data } = await supabase.from("admin_permission_presets").select("*").eq("id", id).maybeSingle();
  return data ? mapPreset(data) : null;
}

export async function countPresetMembers(supabase: DbClient, presetId: string): Promise<number> {
  const { count, error } = await supabase
    .from("admin_users")
    .select("id", { count: "exact", head: true })
    .eq("preset_id", presetId);
  if (error) return 0;
  return count ?? 0;
}

export class PresetNameTakenError extends Error {
  constructor() {
    super("پیش‌تنظیمی با این نام از قبل وجود دارد.");
  }
}

export async function createAdminPermissionPreset(
  supabase: DbClient,
  input: { name: string; description: string | null; permissions: string[] },
  adminId: string
): Promise<AdminPermissionPreset> {
  const { data, error } = await supabase
    .from("admin_permission_presets")
    .insert({
      name: input.name,
      description: input.description,
      permissions: sanitizePresetPermissions(input.permissions),
      created_by: adminId
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new PresetNameTakenError();
    throw new Error("ساخت پیش‌تنظیم دسترسی ناموفق بود.");
  }
  return mapPreset(data);
}

/** ویرایش پیش‌تنظیم: دسترسی همهٔ اعضای آن هم‌زمان به‌روز می‌شود */
export async function updateAdminPermissionPreset(
  supabase: DbClient,
  id: string,
  input: { name?: string; description?: string | null; permissions?: string[] }
): Promise<{ preset: AdminPermissionPreset; membersUpdated: number }> {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description;
  if (input.permissions !== undefined) update.permissions = sanitizePresetPermissions(input.permissions);

  const { data, error } = await supabase.from("admin_permission_presets").update(update).eq("id", id).select("*").single();
  if (error) {
    if (error.code === "23505") throw new PresetNameTakenError();
    throw new Error("ذخیرهٔ پیش‌تنظیم دسترسی ناموفق بود.");
  }
  const preset = mapPreset(data);

  const { count, error: propagateError } = await supabase
    .from("admin_users")
    .update({ permissions: preset.permissions })
    .eq("preset_id", id);
  if (propagateError) throw new Error("به‌روزرسانی اعضای پیش‌تنظیم ناموفق بود.");
  return { preset, membersUpdated: count ?? 0 };
}

/**
 * حذف پیش‌تنظیم: دسترسی اعضایش به‌صورت رونوشت ثابت در حساب‌شان می‌ماند
 * (شکاف دسترسی پیدا نمی‌کنند) و preset_id آن‌ها خالی می‌شود.
 */
export async function deleteAdminPermissionPreset(supabase: DbClient, id: string): Promise<number> {
  const preset = await getAdminPermissionPreset(supabase, id);
  if (!preset) throw new Error("پیش‌تنظیم دسترسی پیدا نشد.");
  const { count, error: snapshotError } = await supabase
    .from("admin_users")
    .update({ permissions: preset.permissions, preset_id: null })
    .eq("preset_id", id);
  if (snapshotError) throw new Error("رونوشت‌برداری دسترسی اعضا ناموفق بود.");

  const { error } = await supabase.from("admin_permission_presets").delete().eq("id", id);
  if (error) throw new Error("حذف پیش‌تنظیم دسترسی ناموفق بود.");
  return count ?? 0;
}
