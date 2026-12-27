import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";

/**
 * پنل اختصاصی پیک موتوری (/courier): ورود پیک با شمارهٔ ثبت‌شده در جدول
 * delivery_persons و کد پیامکی؛ نشست در جدول sessions با user_type «courier»
 * و user_id برابر شناسهٔ همان پیک است و فقط سفارش‌های سپرده‌شده به خودش را
 * می‌بیند و تغییر می‌دهد.
 */

export const COURIER_COOKIE = "tart_courier_session";
const COURIER_TTL_SECONDS = 12 * 60 * 60; // ۱۲ ساعت

export interface CourierAccount {
  id: string;
  fullName: string;
  phone: string;
  vehicle: string | null;
}

export interface CourierSession {
  sessionId: string;
  courier: CourierAccount;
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

/** ساخت نشست پیک و بازگرداندن توکن خام (فقط داخل کوکی می‌رود) */
export async function createCourierSession(
  supabase: DbClient,
  courierId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {}
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + COURIER_TTL_SECONDS * 1000).toISOString();
  const { error } = await supabase.from("sessions").insert({
    user_type: "courier",
    user_id: courierId,
    token_hash: sha256(token),
    ip_address: meta.ip ?? null,
    user_agent: meta.userAgent ?? null,
    expires_at: expiresAt
  });
  if (error) throw new Error("ساخت نشست ناموفق بود؛ دوباره تلاش کنید.");
  return token;
}

export async function setCourierCookie(token: string): Promise<void> {
  cookies().set(COURIER_COOKIE, token, cookieOptions(COURIER_TTL_SECONDS));
}

export async function clearCourierCookie(): Promise<void> {
  cookies().set(COURIER_COOKIE, "", { ...cookieOptions(0), maxAge: 0 });
}

/** نشست پیک جاری یا null — فقط پیک فعالِ خود صاحب نشست برمی‌گردد */
export async function getCourierSession(): Promise<CourierSession | null> {
  const supabase = getSupabaseAdmin();
  const token = cookies().get(COURIER_COOKIE)?.value;
  if (!supabase || !token) return null;
  const { data, error } = await supabase
    .from("sessions")
    .select("id, user_id, expires_at, revoked_at")
    .eq("token_hash", sha256(token))
    .eq("user_type", "courier")
    .is("revoked_at", null)
    .maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  const { data: courier } = await supabase
    .from("delivery_persons")
    .select("id, full_name, phone, vehicle, is_active")
    .eq("id", data.user_id)
    .maybeSingle();
  if (!courier || courier.is_active === false) return null;
  return {
    sessionId: data.id,
    courier: {
      id: String(courier.id),
      fullName: String(courier.full_name ?? ""),
      phone: String(courier.phone ?? ""),
      vehicle: courier.vehicle ? String(courier.vehicle) : null
    }
  };
}

/** باطل‌کردن نشست پیک با توکن کوکی (خروج) */
export async function revokeCourierSession(token: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !token) return;
  await supabase
    .from("sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", sha256(token))
    .eq("user_type", "courier");
}
