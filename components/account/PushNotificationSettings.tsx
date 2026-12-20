"use client";

import { useEffect, useState } from "react";
import { formatJalali } from "@/lib/jalali";

type PushDevice = { id: string; deviceLabel: string; createdAt: string };
type Notice = { type: "ok" | "err"; text: string };

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
  return output;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function failureMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && /[\u0600-\u06FF]/.test(error.message)) return error.message;
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "اجازهٔ اعلان در مرورگر بسته است؛ از تنظیمات مرورگر اجازه دهید.";
  if (name === "AbortError") return "اشتراک اعلان لغو شد؛ دوباره تلاش کنید.";
  return fallback;
}

export default function PushNotificationSettings({
  initialDevices,
  configured,
  publicKey
}: {
  initialDevices: PushDevice[];
  configured: boolean;
  publicKey: string | null;
}) {
  const [devices, setDevices] = useState<PushDevice[]>(initialDevices);
  const [unsupported, setUnsupported] = useState(false);
  const [browserSubscribed, setBrowserSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const canSubscribe = configured && Boolean(publicKey) && !unsupported;

  useEffect(() => {
    let active = true;
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setUnsupported(true);
      return;
    }
    (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = registration ? await registration.pushManager.getSubscription() : null;
        if (active) setBrowserSubscribed(Boolean(subscription));
      } catch {
        // بررسی اشتراک فعلی مرورگر خطایی در صفحه ایجاد نمی‌کند.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function subscribe() {
    if (busy) return;
    setNotice(null);
    if (unsupported) {
      setNotice({ type: "err", text: "مرورگر شما از اعلان فشاری پشتیبانی نمی‌کند؛ اعلان‌ها در «اعلان‌های من» دیده می‌شوند." });
      return;
    }
    if (!configured || !publicKey) {
      setNotice({ type: "err", text: "اعلان فشاری هنوز روی سرور تنظیم نشده است؛ پس از تنظیم کلید VAPID دوباره تلاش کنید." });
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setNotice({ type: "err", text: "اجازهٔ اعلان در مرورگر بسته است؛ از تنظیمات مرورگر اجازه دهید." });
        return;
      }
      if (permission !== "granted") {
        setNotice({ type: "err", text: "اجازهٔ اعلان داده نشد؛ دوباره تلاش کنید." });
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const currentKey = subscription.options.applicationServerKey
          ? bytesToBase64Url(new Uint8Array(subscription.options.applicationServerKey))
          : "";
        if (currentKey && currentKey !== publicKey) {
          await subscription.unsubscribe();
          subscription = null;
        }
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      }

      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh ?? "";
      const auth = json.keys?.auth ?? "";
      if (!subscription.endpoint || !p256dh || !auth) {
        throw new Error("کلیدهای اشتراک مرورگر کامل نیستند؛ دوباره تلاش کنید.");
      }

      const response = await fetch("/api/account/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: { p256dh, auth },
          userAgent: navigator.userAgent
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "ذخیرهٔ اشتراک اعلان انجام نشد؛ دوباره تلاش کنید.");
      }
      setDevices((result.devices ?? []) as PushDevice[]);
      setBrowserSubscribed(true);
      setNotice({
        type: "ok",
        text: "اعلان فشاری برای این دستگاه فعال شد؛ از تغییر وضعیت سفارش خبردار می‌شوید."
      });
    } catch (error) {
      setNotice({ type: "err", text: failureMessage(error, "فعال‌سازی اعلان فشاری انجام نشد؛ دوباره تلاش کنید.") });
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    if (busy) return;
    setNotice(null);
    setBusy(true);
    try {
      const response = await fetch("/api/account/push", { method: "DELETE" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "قطع اشتراک اعلان انجام نشد؛ دوباره تلاش کنید.");
      }

      try {
        if ("serviceWorker" in navigator) {
          const registration = await navigator.serviceWorker.getRegistration();
          const subscription = registration ? await registration.pushManager.getSubscription() : null;
          if (subscription) await subscription.unsubscribe();
        }
      } catch {
        // سرور اشتراک را حذف کرده است؛ این خطا مانع قطع اعلان‌ها نیست.
      }

      setDevices((result.devices ?? []) as PushDevice[]);
      setBrowserSubscribed(false);
      setNotice({ type: "ok", text: result.message ?? "اشتراک اعلان فشاری قطع شد." });
    } catch (error) {
      setNotice({ type: "err", text: failureMessage(error, "قطع اشتراک اعلان انجام نشد؛ دوباره تلاش کنید.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="web-push-title"
      className="rounded-3xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">اعلان فشاری وب</p>
          <h2 id="web-push-title" className="mt-1 text-lg font-extrabold">خبر از تغییر سفارش</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
            با فعال‌کردن اعلان فشاری، تغییر وضعیت سفارش‌ها، موجود شدن نان‌های «خبرم کن» و
            پیش‌نویس اشتراک هفتگی در همین مرورگر به شما اطلاع داده می‌شود.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
            devices.length > 0 ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"
          }`}
        >
          {devices.length > 0
            ? `${devices.length.toLocaleString("fa-IR")} دستگاه فعال`
            : "هنوز فعال نشده"}
        </span>
      </div>

      {!configured && (
        <p className="mt-4 rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3 text-xs leading-6 text-tart-brown">
          اعلان فشاری هنوز روی سرور تنظیم نشده است؛ پس از تنظیم کلید VAPID می‌توانید آن را فعال کنید.
        </p>
      )}
      {unsupported && (
        <p className="mt-4 rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3 text-xs leading-6 text-tart-brown">
          مرورگر شما از اعلان فشاری پشتیبانی نمی‌کند؛ اعلان‌ها در «اعلان‌های من» دیده می‌شوند.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {(!browserSubscribed || devices.length === 0) && (
          <button
            type="button"
            onClick={() => void subscribe()}
            disabled={busy || !canSubscribe}
            className="min-h-12 rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
          >
            {busy ? "در حال فعال‌سازی…" : "خبرم کن از تغییر سفارش"}
          </button>
        )}
        {(browserSubscribed || devices.length > 0) && (
          <button
            type="button"
            onClick={() => void unsubscribe()}
            disabled={busy}
            className="min-h-12 rounded-full border border-tart-charcoal/15 bg-white px-6 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 disabled:opacity-50"
          >
            {busy ? "در حال قطع…" : "قطع اشتراک اعلان"}
          </button>
        )}
      </div>

      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={`mt-3 rounded-xl p-3 text-xs leading-6 ${
            notice.type === "err" ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-green/10 text-tart-green"
          }`}
        >
          {notice.text}
        </p>
      )}

      <div className="mt-5 border-t border-tart-charcoal/8 pt-4">
        <h3 className="text-sm font-extrabold">دستگاه‌های فعال</h3>
        {devices.length === 0 ? (
          <p className="mt-2 text-xs leading-6 text-tart-muted">
            هنوز دستگاهی برای دریافت اعلان فشاری ثبت نشده است.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {devices.map((device) => (
              <li
                key={device.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tart-cream px-3.5 py-2.5 text-xs"
              >
                <span className="font-bold">{device.deviceLabel}</span>
                <span className="text-tart-muted">{formatJalali(device.createdAt, true)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
