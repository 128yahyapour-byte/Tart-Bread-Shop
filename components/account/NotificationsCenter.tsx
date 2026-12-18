"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatJalali } from "@/lib/jalali";
import type { CustomerNotification } from "@/lib/notifications-center";
import { NOTIFICATIONS_UNREAD_EVENT } from "@/components/account/AccountNotificationsBell";

type Notice = { type: "ok" | "err"; text: string };

function safeLink(value: string | null): string | null {
  const link = (value ?? "").trim();
  if (!link || !link.startsWith("/") || link.startsWith("//")) return null;
  return link;
}

function bellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  );
}

export default function NotificationsCenter({
  initialNotifications,
  initialHasMore,
  initialUnreadCount
}: {
  initialNotifications: CustomerNotification[];
  initialHasMore: boolean;
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<CustomerNotification[]>(initialNotifications);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [readAllBusy, setReadAllBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  function broadcastUnread(value: number) {
    setUnreadCount(value);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UNREAD_EVENT, { detail: value }));
    }
  }

  async function markRead(notification: CustomerNotification): Promise<boolean> {
    if (notification.is_read) return true;
    const response = await fetch(`/api/account/notifications/${encodeURIComponent(notification.id)}/read`, {
      method: "POST"
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      throw new Error(result?.message ?? "علامت‌گذاری اعلان انجام نشد؛ دوباره تلاش کنید.");
    }
    const now = new Date().toISOString();
    setNotifications((current) =>
      current.map((item) =>
        item.id === notification.id ? { ...item, is_read: true, read_at: item.read_at ?? now } : item
      )
    );
    const nextUnread = Math.max(0, unreadCount - 1);
    broadcastUnread(nextUnread);
    return true;
  }

  async function openNotification(notification: CustomerNotification, link: string | null) {
    if (busyId) return;
    setNotice(null);
    if (!notification.is_read) {
      setBusyId(notification.id);
      try {
        await markRead(notification);
      } catch (error) {
        setNotice({ type: "err", text: error instanceof Error ? error.message : "علامت‌گذاری اعلان انجام نشد؛ دوباره تلاش کنید." });
      } finally {
        setBusyId(null);
      }
    }
    if (link) {
      router.push(link);
      router.refresh();
    } else if (!notification.is_read) {
      router.refresh();
    }
  }

  async function markAllRead() {
    if (readAllBusy || unreadCount === 0) return;
    setReadAllBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/account/notifications/read-all", { method: "POST" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "خوانده‌شدن همهٔ اعلان‌ها انجام نشد؛ دوباره تلاش کنید.");
      }
      const now = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) => (item.is_read ? item : { ...item, is_read: true, read_at: item.read_at ?? now }))
      );
      broadcastUnread(0);
      setNotice({ type: "ok", text: result.message ?? "همهٔ اعلان‌ها خوانده‌شده شد." });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "خوانده‌شدن همهٔ اعلان‌ها انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setReadAllBusy(false);
    }
  }

  async function loadOlder() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/account/notifications?offset=${notifications.length}`, { cache: "no-store" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "اعلان‌های قدیمی‌تر بارگذاری نشد؛ دوباره تلاش کنید.");
      }
      const incoming = (result.notifications ?? []) as CustomerNotification[];
      setNotifications((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...incoming.filter((item) => !seen.has(item.id))];
      });
      setHasMore(Boolean(result.hasMore));
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "اعلان‌های قدیمی‌تر بارگذاری نشد؛ دوباره تلاش کنید." });
    } finally {
      setLoadingMore(false);
    }
  }

  const rowInner = (notification: CustomerNotification) => (
    <>
      <span
        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${
          notification.is_read ? "bg-tart-cream text-tart-muted" : "bg-tart-red/10 text-tart-red-dark"
        }`}
      >
        {bellIcon()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <strong className="block text-sm leading-6">{notification.title}</strong>
          {!notification.is_read && (
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-tart-red" aria-label="خوانده‌نشده" />
          )}
        </span>
        {notification.body && (
          <span className="mt-1 block text-xs leading-6 text-tart-muted">{notification.body}</span>
        )}
        <span className="mt-2 flex items-center justify-between gap-2 text-tart-muted">
          <time className="font-nums text-[10px]">{formatJalali(notification.created_at, true)}</time>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </span>
      </span>
    </>
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">اعلان‌های حساب</p>
            <h2 className="mt-1 text-xl font-extrabold">اعلان‌های من</h2>
            <p className="mt-1 text-sm text-tart-muted">
              {unreadCount > 0
                ? `${unreadCount.toLocaleString("fa-IR")} اعلان خوانده‌نشده دارید.`
                : "همهٔ اعلان‌ها خوانده شده‌اند."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void markAllRead()}
            disabled={readAllBusy || unreadCount === 0}
            className="rounded-full border border-tart-red/25 bg-white px-5 py-2.5 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {readAllBusy ? "در حال خواندن…" : "همه را خوانده‌شده کن"}
          </button>
        </div>
      </div>

      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
            notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"
          }`}
        >
          {notice.text}
        </p>
      )}

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white px-5 py-12 text-center">
          <span aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-tart-cream text-tart-red">
            {bellIcon()}
          </span>
          <h3 className="mt-4 text-lg font-extrabold">هنوز اعلانی ندارید</h3>
          <p className="mt-2 text-sm leading-7 text-tart-muted">
            وقتی سفارش‌ها، اشتراک هفتگی یا «خبرم کن» خبری داشته باشد، همین‌جا می‌بینید.
          </p>
          <Link href="/products" className="mt-5 inline-flex rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
            دیدن نان‌ها
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <ul className="divide-y divide-tart-charcoal/6">
            {notifications.map((notification) => {
              const link = safeLink(notification.link);
              const busy = busyId === notification.id;
              const rowClass = `flex w-full items-start gap-3 px-4 py-4 text-right transition hover:bg-tart-cream/60 ${busy ? "opacity-60" : ""}`;
              if (link) {
                return (
                  <li key={notification.id}>
                    <Link
                      href={link}
                      onClick={(event) => {
                        if (busyId) {
                          event.preventDefault();
                          return;
                        }
                        if (!notification.is_read) {
                          event.preventDefault();
                          void openNotification(notification, link);
                        }
                      }}
                      className={rowClass}
                      aria-label={`${notification.title}${notification.is_read ? "" : "، خوانده‌نشده"}`}
                    >
                      {rowInner(notification)}
                    </Link>
                  </li>
                );
              }
              return (
                <li key={notification.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openNotification(notification, null)}
                    className={rowClass}
                    aria-label={`${notification.title}${notification.is_read ? "" : "، خوانده‌نشده"}`}
                  >
                    {rowInner(notification)}
                  </button>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <div className="flex justify-center border-t border-tart-charcoal/6 p-4">
              <button
                type="button"
                onClick={() => void loadOlder()}
                disabled={loadingMore}
                className="rounded-full border border-tart-charcoal/10 bg-tart-cream px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
              >
                {loadingMore ? "در حال بارگذاری…" : "بارگذاری اعلان‌های قدیمی‌تر"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
