"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AnnouncementItem } from "@/lib/announcements";

const STORAGE_KEY = "tart-announcement-dismissed";

/**
 * نوار اطلاعیهٔ فروشگاه زیر سربرگ. بستن برای همان نشست نگه داشته می‌شود
 * (sessionStorage) و با تغییر اطلاعیه، نوار تازه دوباره دیده می‌شود.
 */
export default function AnnouncementBar({ announcement }: { announcement: AnnouncementItem }) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(STORAGE_KEY) === announcement.id);
    } catch {
      /* بدون حافظهٔ نشست هم نوار دیده می‌شود */
    }
  }, [announcement.id]);

  if (dismissed) return null;

  const warning = announcement.type === "warning";

  function dismiss() {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, announcement.id);
    } catch {
      /* نادیده گرفتن */
    }
    setDismissed(true);
  }

  return (
    <div
      role="status"
      data-print-hide
      className={`border-b text-sm ${warning ? "border-tart-red/20 bg-tart-red/10 text-tart-red-dark" : "border-tart-charcoal/10 bg-tart-wheat/60 text-tart-charcoal"}`}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-1">
        <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${warning ? "bg-tart-red/15" : "bg-tart-charcoal/8"}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
            {warning ? (
              <>
                <path d="M12 4 3.5 19h17L12 4Z" />
                <path d="M12 10v4" />
                <path d="M12 17.2v.1" />
              </>
            ) : (
              <>
                <path d="m4 10 12-5v14L4 14" />
                <path d="M6 14v4a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3" />
                <path d="M19 9.5v5" />
              </>
            )}
          </svg>
        </span>
        <p className="min-w-0 flex-1 py-2 leading-7">
          <span className="sr-only">{warning ? "هشدار: " : "اطلاعیه: "}</span>
          {announcement.link ? (
            <Link
              href={announcement.link}
              className="font-bold underline decoration-dotted decoration-1 underline-offset-4 hover:decoration-solid"
            >
              {announcement.text}
            </Link>
          ) : (
            <span className="font-bold">{announcement.text}</span>
          )}
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="بستن اطلاعیه"
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition ${warning ? "hover:bg-tart-red/15" : "hover:bg-tart-charcoal/8"}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
