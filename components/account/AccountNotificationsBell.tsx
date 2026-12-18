"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export const NOTIFICATIONS_UNREAD_EVENT = "tart:notifications-unread";

function countLabel(value: number): string {
  return value > 99 ? "۹۹+" : value.toLocaleString("fa-IR");
}

export default function AccountNotificationsBell({
  initialUnreadCount,
  variant = "header"
}: {
  initialUnreadCount: number;
  variant?: "header" | "nav";
}) {
  const [unread, setUnread] = useState(initialUnreadCount);

  useEffect(() => {
    setUnread(initialUnreadCount);
  }, [initialUnreadCount]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      const value = Number(detail);
      if (Number.isFinite(value) && value >= 0) setUnread(Math.floor(value));
    };
    window.addEventListener(NOTIFICATIONS_UNREAD_EVENT, handler);
    return () => window.removeEventListener(NOTIFICATIONS_UNREAD_EVENT, handler);
  }, []);

  const bell = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={variant === "header" ? "h-5 w-5" : "h-4 w-4"}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  );
  const ariaLabel = unread > 0
    ? `اعلان‌ها، ${countLabel(unread)} اعلان خوانده‌نشده`
    : "اعلان‌ها";

  if (variant === "nav") {
    return (
      <Link
        href="/account/notifications"
        aria-label={ariaLabel}
        className="inline-flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
      >
        {bell}
        اعلان‌ها
        {unread > 0 && (
          <span className="rounded-full bg-tart-red px-1.5 py-0.5 font-nums text-[10px] font-bold leading-none text-white">
            {countLabel(unread)}
          </span>
        )}
      </Link>
    );
  }

  return (
    <Link
      href="/account/notifications"
      aria-label={ariaLabel}
      className="relative grid h-10 w-10 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
    >
      {bell}
      {unread > 0 && (
        <span className="absolute -left-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-tart-red px-1 font-nums text-[10px] font-bold leading-none text-white">
          {countLabel(unread)}
        </span>
      )}
    </Link>
  );
}
