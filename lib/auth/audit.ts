import { getSupabaseAdmin } from "@/lib/supabase/server";

/** ثبت هر اقدام مدیر در audit_log با مقادیر قبل/بعد */
export async function logAdminAction(
  adminId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  oldValues: unknown,
  newValues: unknown,
  meta: { ip?: string | null; userAgent?: string | null } = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase.from("audit_log").insert({
    admin_id: adminId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    old_values: oldValues ?? null,
    new_values: newValues ?? null,
    ip_address: meta.ip ?? null,
    user_agent: meta.userAgent ?? null
  });
}
