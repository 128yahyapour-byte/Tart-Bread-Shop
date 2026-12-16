import { isIP } from "node:net";
import { getSupabaseAdmin } from "@/lib/supabase/server";

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length < 7 ? "[پنهان]" : `${digits.slice(0, 3)}••••${digits.slice(-2)}`;
}

function maskEmail(value: string): string {
  const [name, domain] = value.split("@");
  if (!domain) return "[پنهان]";
  return `${name.slice(0, 1)}***@${domain}`;
}

function maskIp(value: string): string | null {
  if (isIP(value) !== 4) return null;
  const parts = value.split(".");
  return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
}

function redact(key: string, value: unknown): unknown {
  if (typeof value === "string") {
    if (/password|token|secret|authorization/i.test(key)) return "[پنهان]";
    if (/phone|mobile/i.test(key)) return maskPhone(value);
    if (/email/i.test(key)) return maskEmail(value);
    if (/^ip(_address)?$/i.test(key)) return maskIp(value);
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => redact(key, item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [childKey, redact(childKey, childValue)]));
  }
  return value;
}

/** ثبت هر اقدام مدیر در audit_log با PII پالایش‌شده */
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
  try {
    await supabase.from("audit_log").insert({
      admin_id: adminId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_values: redact("old_values", oldValues ?? null),
      new_values: redact("new_values", newValues ?? null),
      ip_address: meta.ip ? maskIp(meta.ip) : null,
      user_agent: meta.userAgent ?? null
    });
  } catch {
    // Audit logging must not expose internal storage errors or break a completed action.
  }
}
