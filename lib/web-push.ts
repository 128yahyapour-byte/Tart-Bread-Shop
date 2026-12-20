import { createECDH } from "node:crypto";
import webpush from "web-push";
import type { DbClient } from "@/lib/db-client";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * اعلان فشاری وب (Web Push) روی همان سرویس‌ورکر PWA.
 * کلید خصوصی VAPID از متغیر WEB_PUSH_PRIVATE_KEY می‌آید و کلید عمومی از همان
 * کلید مشتق می‌شود تا مرورگر بتواند مشترک شود. اگر کلید تنظیم نشده باشد،
 * ارسال فشاری بی‌صدا انجام نمی‌شود و هیچ خطایی مسیر سفارش را نمی‌گیرد.
 */

export interface PushDevice {
  id: string;
  deviceLabel: string;
  createdAt: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}

export interface WebPushPayload {
  title: string;
  body: string;
  link: string;
  tag?: string;
}

export interface WebPushResult {
  sent: number;
  failed: number;
  removed: number;
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function decodeBase64Url(value: string): Buffer | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || !BASE64URL.test(trimmed)) return null;
  try {
    return Buffer.from(trimmed, "base64url");
  } catch {
    return null;
  }
}

function vapidKeyPair(): { publicKey: string; privateKey: string } | null {
  const privateRaw = decodeBase64Url(env.webPushPrivateKey);
  if (!privateRaw || privateRaw.length !== 32) return null;
  const providedPublic = decodeBase64Url(env.webPushPublicKey);
  if (providedPublic && providedPublic.length === 65 && providedPublic[0] === 0x04) {
    return {
      publicKey: providedPublic.toString("base64url"),
      privateKey: privateRaw.toString("base64url")
    };
  }
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(privateRaw);
    const publicRaw = ecdh.getPublicKey();
    if (publicRaw.length !== 65) return null;
    return {
      publicKey: publicRaw.toString("base64url"),
      privateKey: privateRaw.toString("base64url")
    };
  } catch {
    return null;
  }
}

export function isWebPushConfigured(): boolean {
  return Boolean(vapidKeyPair());
}

/** کلید عمومی VAPID (base64url) برای PushManager.subscribe در مرورگر */
export function webPushPublicKey(): string | null {
  return vapidKeyPair()?.publicKey ?? null;
}

export function isValidPushEndpoint(value: string): boolean {
  const endpoint = String(value ?? "").trim();
  if (!endpoint || endpoint.length > 1024) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isValidPushP256dh(value: string): boolean {
  const raw = decodeBase64Url(value);
  return Boolean(raw && raw.length === 65 && raw[0] === 0x04);
}

export function isValidPushAuth(value: string): boolean {
  const raw = decodeBase64Url(value);
  return Boolean(raw && raw.length === 16);
}

/** نام خوانا برای دستگاه از روی user-agent مرورگر (برای فهرست دستگاه‌های فعال) */
export function pushDeviceLabel(userAgent: string | null | undefined): string {
  const ua = String(userAgent ?? "");
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /OPR\//i.test(ua)
      ? "Opera"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Chrome\//i.test(ua)
          ? "Chrome"
          : /Safari\//i.test(ua)
            ? "Safari"
            : "مرورگر";
  const os = /Android/i.test(ua)
    ? "اندروید"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "ویندوز"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "مک"
          : /Linux/i.test(ua)
            ? "لینوکس"
            : "";
  return os ? `${browser} روی ${os}` : browser;
}

export async function listPushDevices(supabase: DbClient, customerId: string): Promise<PushDevice[]> {
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("id, user_agent, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("فهرست دستگاه‌های اعلان بارگذاری نشد؛ دوباره تلاش کنید.");
  return (data ?? []).map((row: any) => ({
    id: String(row.id),
    deviceLabel: pushDeviceLabel(row.user_agent),
    createdAt: String(row.created_at)
  }));
}

export async function savePushSubscription(
  supabase: DbClient,
  customerId: string,
  input: PushSubscriptionInput
): Promise<PushDevice[]> {
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      {
        customer_id: customerId,
        endpoint: input.endpoint.trim(),
        p256dh: input.p256dh.trim(),
        auth: input.auth.trim(),
        user_agent: input.userAgent ? input.userAgent.slice(0, 500) : null,
        updated_at: new Date().toISOString()
      },
      { onConflict: "endpoint" }
    );
  if (error) throw new Error("ذخیرهٔ اشتراک اعلان انجام نشد؛ دوباره تلاش کنید.");
  return listPushDevices(supabase, customerId);
}

export async function removePushSubscriptions(
  supabase: DbClient,
  customerId: string,
  endpoint?: string
): Promise<PushDevice[]> {
  let query = supabase.from("push_subscriptions").delete().eq("customer_id", customerId);
  if (endpoint) query = query.eq("endpoint", endpoint.trim());
  const { error } = await query;
  if (error) throw new Error("قطع اشتراک اعلان انجام نشد؛ دوباره تلاش کنید.");
  return listPushDevices(supabase, customerId);
}

/** ارسال یک اعلان فشاری به همهٔ دستگاه‌های فعال یک مشتری؛ خطاها هرگز پرتاب نمی‌شوند */
export async function sendWebPushToCustomer(
  customerId: string,
  payload: WebPushPayload,
  client?: DbClient | null
): Promise<WebPushResult> {
  const result: WebPushResult = { sent: 0, failed: 0, removed: 0 };
  try {
    const customer = String(customerId ?? "");
    if (!customer) return result;
    const keys = vapidKeyPair();
    if (!keys) return result;
    const supabase = client ?? getSupabaseAdmin();
    if (!supabase) return result;

    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("customer_id", customer)
      .limit(50);
    if (error || !(data ?? []).length) return result;

    const link = payload.link.startsWith("/") && !payload.link.startsWith("//")
      ? payload.link
      : "/account/notifications";
    const message = JSON.stringify({
      title: payload.title.slice(0, 200),
      body: payload.body.slice(0, 1000),
      url: link,
      ...(payload.tag ? { tag: payload.tag.slice(0, 120) } : {})
    });

    webpush.setVapidDetails(env.webPushSubject, keys.publicKey, keys.privateKey);
    const invalidIds: string[] = [];

    await Promise.all(
      (data ?? []).map(async (row: any) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: String(row.endpoint),
              keys: { p256dh: String(row.p256dh), auth: String(row.auth) }
            },
            message,
            { TTL: 3600, urgency: "normal", timeout: 8000 }
          );
          result.sent += 1;
        } catch (sendError) {
          result.failed += 1;
          const statusCode = (sendError as { statusCode?: number } | null)?.statusCode;
          if (statusCode === 404 || statusCode === 410) invalidIds.push(String(row.id));
        }
      })
    );

    if (invalidIds.length) {
      try {
        await supabase.from("push_subscriptions").delete().in("id", invalidIds);
        result.removed = invalidIds.length;
      } catch {
        // حذف اشتراک باطل هم نباید مسیر اصلی را متوقف کند.
      }
    }
    return result;
  } catch {
    return result;
  }
}
