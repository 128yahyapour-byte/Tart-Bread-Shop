import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { loadBakeries, type Bakery } from "@/lib/bakeries";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";

/**
 * پنل اختصاصی هر نانوایی (/bakery): ورود صاحب نانوایی با شمارهٔ ثبت‌شده و کد
 * پیامکی، نشست محدود به همان نانوایی و روند وضعیت درخواست‌های عمده‌فروشی.
 * نشست در جدول sessions با user_type «bakery» و شناسهٔ پایدار برگرفته از نامک
 * نانوایی ذخیره می‌شود و تنها همان نانوایی برگردانده می‌شود.
 */

export const BAKERY_COOKIE = "tart_bakery_session";
const BAKERY_TTL_SECONDS = 12 * 60 * 60; // ۱۲ ساعت

// برچسب‌ها و گذرهای وضعیت درخواست‌های عمده‌فروشی: در lib/b2b-status.ts (امن برای کلاینت)
export {
  B2B_STATUSES,
  type B2BStatus,
  B2B_STATUS_LABELS,
  B2B_STATUS_CHIP_CLASSES,
  B2B_ACTIONS,
  type B2BAction,
  B2B_ACTION_LABELS,
  canApplyB2BAction,
  allowedB2BActions,
  applyB2BAction,
  b2bStatusLabel
} from "@/lib/b2b-status";

export interface BakerySession {
  sessionId: string;
  bakery: Bakery;
}

const SESSION_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8"; // uuid v5 / URL

/** شناسهٔ پایدار uuid برای هر نانوایی از نامک آن (برای sessions.user_id) */
export function bakerySessionId(slug: string): string {
  const namespace = SESSION_NAMESPACE.replace(/-/g, "");
  const bytes = new Uint8Array(16);
  for (let index = 0; index < 16; index += 1) {
    bytes[index] = Number.parseInt(namespace.slice(index * 2, index * 2 + 2), 16);
  }
  const hash = createHash("sha1").update(Buffer.from(bytes)).update(slug).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32)
  ].join("-");
}

const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge
  };
}

/** ساخت نشست نانوایی و بازگرداندن توکن خام (فقط داخل کوکی می‌رود) */
export async function createBakerySession(
  supabase: DbClient,
  slug: string,
  meta: { ip?: string | null; userAgent?: string | null } = {}
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + BAKERY_TTL_SECONDS * 1000).toISOString();
  const { error } = await supabase.from("sessions").insert({
    user_type: "bakery",
    user_id: bakerySessionId(slug),
    token_hash: sha256(token),
    ip_address: meta.ip ?? null,
    user_agent: meta.userAgent ?? null,
    expires_at: expiresAt
  });
  if (error) throw new Error("ساخت نشست ناموفق بود؛ دوباره تلاش کنید.");
  return token;
}

export async function setBakeryCookie(token: string): Promise<void> {
  cookies().set(BAKERY_COOKIE, token, cookieOptions(BAKERY_TTL_SECONDS));
}

export async function clearBakeryCookie(): Promise<void> {
  cookies().set(BAKERY_COOKIE, "", { ...cookieOptions(0), maxAge: 0 });
}

/** نشست نانوایی جاری یا null — فقط نانوایی خود صاحب نشست برمی‌گردد */
export async function getBakerySession(): Promise<BakerySession | null> {
  const supabase = getSupabaseAdmin();
  const token = cookies().get(BAKERY_COOKIE)?.value;
  if (!supabase || !token) return null;
  const { data, error } = await supabase
    .from("sessions")
    .select("id, user_id, expires_at, revoked_at")
    .eq("token_hash", sha256(token))
    .eq("user_type", "bakery")
    .is("revoked_at", null)
    .maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) return null;

  let bakery: Bakery | null = null;
  try {
    const bakeries = await loadBakeries();
    bakery = bakeries.find((item) => bakerySessionId(item.slug) === data.user_id) ?? null;
  } catch {
    return null;
  }
  if (!bakery) return null;
  return { sessionId: data.id, bakery };
}

/** باطل‌کردن نشست نانوایی با توکن کوکی (خروج) */
export async function revokeBakerySession(token: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !token) return;
  await supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", sha256(token))
    .eq("user_type", "bakery");
}
