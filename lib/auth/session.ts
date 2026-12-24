import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";

export const CUSTOMER_COOKIE = "tart_customer_session";
export const ADMIN_COOKIE = "tart_admin_session";

/** سشن مشتری: ۱۸۰ روز با تمدید لغزان · سشن مدیر: ۲ ساعت با تمدید لغزان */
const CUSTOMER_TTL_SECONDS = 180 * 24 * 60 * 60;
const ADMIN_TTL_SECONDS = 2 * 60 * 60;

export interface CustomerRecord {
  id: string;
  phone: string;
  full_name: string;
  email: string | null;
  is_vip: boolean;
  is_blocked: boolean;
  phone_verified: boolean;
  has_password: boolean;
}

export interface AdminRecord {
  id: string;
  phone: string | null;
  full_name: string;
  role: "super_admin" | "admin" | "staff" | "accountant";
  must_change_password: boolean;
  permissions: string[] | null;
}

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    /* lax (نه strict) تا ورود از پیوند پیامک، واتس‌اپ و بازگشت از درگاه پرداخت هم نشست را بشناسد */
    sameSite: "lax" as const,
    path: "/",
    maxAge
  };
}

/** ساخت سشن در جدول sessions و بازگرداندن توکن خام (فقط داخل کوکی می‌رود) */
export async function createSession(
  supabase: DbClient,
  userType: "customer" | "admin",
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {}
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + (userType === "admin" ? ADMIN_TTL_SECONDS : CUSTOMER_TTL_SECONDS) * 1000
  ).toISOString();
  const { error } = await supabase.from("sessions").insert({
    user_type: userType,
    user_id: userId,
    token_hash: sha256(token),
    ip_address: meta.ip ?? null,
    user_agent: meta.userAgent ?? null,
    expires_at: expiresAt
  });
  if (error) throw new Error("ساخت نشست ناموفق بود؛ دوباره تلاش کنید.");
  return token;
}

export async function setSessionCookie(name: string, token: string, userType: "customer" | "admin") {
  const store = cookies();
  store.set(name, token, cookieOptions(userType === "admin" ? ADMIN_TTL_SECONDS : CUSTOMER_TTL_SECONDS));
}

export async function clearSessionCookie(name: string) {
  const store = cookies();
  store.set(name, "", { ...cookieOptions(0), maxAge: 0 });
}

async function readSession(
  supabase: DbClient,
  userType: "customer" | "admin",
  token: string
) {
  const tokenHash = sha256(token);
  const baseColumns = "id, user_id, expires_at, revoked_at, created_at";
  let hasLastUsed = true;
  let result = await supabase
    .from("sessions")
    .select(`${baseColumns}, last_used_at`)
    .eq("token_hash", tokenHash)
    .eq("user_type", userType)
    .is("revoked_at", null)
    .maybeSingle();
  if (result.error && String(result.error.message ?? "").includes("last_used_at")) {
    /* تا migration ستون آخرین استفاده اعمال نشود، بدون آن ادامه بده */
    hasLastUsed = false;
    result = await supabase
      .from("sessions")
      .select(baseColumns)
      .eq("token_hash", tokenHash)
      .eq("user_type", userType)
      .is("revoked_at", null)
      .maybeSingle();
  }
  const data = result.data as {
    id: string;
    user_id: string;
    expires_at: string;
    revoked_at: string | null;
    created_at?: string | null;
    last_used_at?: string | null;
  } | null;
  if (result.error || !data) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) return null;

  /* آخرین استفاده برای صفحهٔ امنیت حساب؛ حداکثر هر دقیقه یک‌بار نوشته می‌شود و خطایش مانع ورود نیست */
  if (hasLastUsed) {
    const lastUsed = data.last_used_at ? new Date(data.last_used_at).getTime() : 0;
    if (!Number.isFinite(lastUsed) || !lastUsed || Date.now() - lastUsed > 60_000) {
      await supabase
        .from("sessions")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", data.id);
    }
  }
  return data;
}

/** سشن مشتری جاری یا null */
export async function getCustomerSession(): Promise<{ session: { id: string }; customer: CustomerRecord } | null> {
  const supabase = getSupabaseAdmin();
  const token = cookies().get(CUSTOMER_COOKIE)?.value;
  if (!supabase || !token) return null;
  const session = await readSession(supabase, "customer", token);
  if (!session) return null;
  const { data: customer, error } = await supabase
    .from("customers")
    .select("id, phone, full_name, email, is_vip, is_blocked, phone_verified, password_hash")
    .eq("id", session.user_id)
    .maybeSingle();
  if (error || !customer || customer.is_blocked) return null;
  return {
    session: { id: session.id },
    customer: {
      id: customer.id,
      phone: customer.phone,
      full_name: customer.full_name,
      email: customer.email,
      is_vip: customer.is_vip,
      is_blocked: customer.is_blocked,
      phone_verified: customer.phone_verified,
      has_password: Boolean(customer.password_hash)
    }
  };
}

/**
 * تمدید لغزان نشست مشتری: اگر بیش از یک‌سوم عمر نشست گذشته باشد، انقضای ردیف
 * sessions و عمر کوکی از نو تنظیم می‌شود تا مشتری «یک‌بار وارد شود و بماند».
 * فقط در Route Handler صدا زده شود (آنجا امکان نوشتن کوکی هست)؛ خطا مانع ادامهٔ کار نیست.
 */
export async function slideCustomerSession(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const store = cookies();
  const token = store.get(CUSTOMER_COOKIE)?.value;
  if (!supabase || !token) return;
  const { data } = await supabase
    .from("sessions")
    .select("id, expires_at")
    .eq("token_hash", sha256(token))
    .eq("user_type", "customer")
    .is("revoked_at", null)
    .maybeSingle();
  const session = data as { id: string; expires_at: string } | null;
  if (!session) return;
  const remaining = new Date(session.expires_at).getTime() - Date.now();
  if (!Number.isFinite(remaining) || remaining <= 0) return;
  if (remaining > (CUSTOMER_TTL_SECONDS * 1000 * 2) / 3) return;
  const nextExpiry = new Date(Date.now() + CUSTOMER_TTL_SECONDS * 1000).toISOString();
  const { error } = await supabase.from("sessions").update({ expires_at: nextExpiry }).eq("id", session.id);
  if (error) return;
  try {
    store.set(CUSTOMER_COOKIE, token, cookieOptions(CUSTOMER_TTL_SECONDS));
  } catch {
    /* در Server Component نوشتن کوکی ممکن نیست؛ دفعهٔ بعد در مسیر API تمدید می‌شود */
  }
}

/**
 * سشن مدیر جاری یا null. با allowRefresh=true (فقط در Route Handlerها) انقضا
 * به‌صورت لغزان تمدید می‌شود؛ در صفحه‌ها فقط خوانده می‌شود.
 */
export async function getAdminSession(allowRefresh = false): Promise<{ sessionId: string; admin: AdminRecord } | null> {
  const supabase = getSupabaseAdmin();
  const token = cookies().get(ADMIN_COOKIE)?.value;
  if (!supabase || !token) return null;
  const session = await readSession(supabase, "admin", token);
  if (!session) return null;

  if (allowRefresh) {
    const remaining = new Date(session.expires_at).getTime() - Date.now();
    if (remaining < (ADMIN_TTL_SECONDS * 1000) / 2) {
      const nextExpiry = new Date(Date.now() + ADMIN_TTL_SECONDS * 1000).toISOString();
      await supabase.from("sessions").update({ expires_at: nextExpiry }).eq("id", session.id);
      try {
        cookies().set(ADMIN_COOKIE, token, cookieOptions(ADMIN_TTL_SECONDS));
      } catch {
        /* در Server Component مقدور نیست؛ کوکی فعلی معتبر می‌ماند */
      }
    }
  }

  const adminResult = await supabase
    .from("admin_users")
    .select("id, phone, full_name, role, must_change_password, is_active, permissions")
    .eq("id", session.user_id)
    .maybeSingle();
  let admin: any = adminResult.data;
  let error: any = adminResult.error;
  if (error && String(error.message ?? "").includes("permissions")) {
    const fallback = await supabase
      .from("admin_users")
      .select("id, phone, full_name, role, must_change_password, is_active")
      .eq("id", session.user_id)
      .maybeSingle();
    admin = fallback.data;
    error = fallback.error;
  }
  if (error || !admin || !admin.is_active) return null;
  const rawPermissions = admin.permissions;
  const permissions = Array.isArray(rawPermissions)
    ? rawPermissions.filter((item: unknown): item is string => typeof item === "string")
    : null;
  return {
    sessionId: session.id,
    admin: {
      id: admin.id,
      phone: admin.phone ?? null,
      full_name: admin.full_name,
      role: admin.role,
      must_change_password: admin.must_change_password,
      permissions
    }
  };
}

/** باطل‌کردن یک سشن با توکن کوکی (برای خروج) */
export async function revokeSession(userType: "customer" | "admin", token: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !token) return;
  await supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", sha256(token))
    .eq("user_type", userType);
}

/** باطل‌کردن همهٔ سشن‌های یک کاربر (مثلاً بعد از تغییر رمز) */
export async function revokeAllSessions(
  supabase: DbClient,
  userType: "customer" | "admin",
  userId: string,
  exceptSessionId?: string
): Promise<void> {
  let query = supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_type", userType)
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (exceptSessionId) query = query.neq("id", exceptSessionId);
  await query;
}
