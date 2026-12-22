"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * ابزارهای دید فهرست‌های پنل: میان‌برهای دیدِ آماده زیر فیلترها (همان فیلترهای
 * پرکاربرد با یک لمس)، دکمهٔ «کپی لینک این فیلتر» که نشانی فعلی صفحه را با
 * همهٔ فیلترها در کلیپ‌بورد کپی می‌کند و چیپ فیلترهای فعال بالای جدول.
 * همه‌چیز در نشانی صفحه است و هیچ API تازه‌ای لازم نیست.
 */

export type FilterViewShortcut = {
  label: string;
  href: string;
  active: boolean;
};

export type ActiveFilterChip = {
  key: string;
  label: string;
  value: string;
  removeHref: string;
};

export default function FilterViewTools({
  shortcuts,
  activeFilters
}: {
  shortcuts: FilterViewShortcut[];
  activeFilters: ActiveFilterChip[];
}) {
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function copyFilterLink() {
    /* نشانی فعلی صفحه با همهٔ فیلترها در کلیپ‌بورد کپی می‌شود */
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ type: "ok", text: "نشانی این فیلتر کپی شد؛ می‌توانید برای همکارتان بفرستید." });
    } catch {
      setNotice({ type: "err", text: "کپی خودکار در دسترس نیست؛ نشانی صفحه را از نوار مرورگر بردارید." });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" aria-label="دیدهای آماده">
        <span className="text-[11px] font-bold text-tart-muted">دیدهای آماده</span>
        {shortcuts.map((shortcut) => (
          <Link
            key={shortcut.label}
            href={shortcut.href}
            aria-current={shortcut.active ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-[11px] font-bold transition ${
              shortcut.active
                ? "border-tart-red/30 bg-tart-red/10 text-tart-red-dark"
                : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
            }`}
          >
            {shortcut.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={copyFilterLink}
          className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-1.5 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" />
            <path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1" />
          </svg>
          کپی لینک این فیلتر
        </button>
      </div>

      {notice && (
        <p
          role="status"
          aria-live="polite"
          className={`text-[11px] font-bold leading-6 ${notice.type === "ok" ? "text-tart-green" : "text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="فیلترهای فعال">
          {activeFilters.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-tart-red/20 bg-tart-red/8 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark"
            >
              <span>
                {chip.label}: {chip.value}
              </span>
              <Link
                href={chip.removeHref}
                aria-label={`حذف فیلتر ${chip.label}`}
                className="grid h-5 w-5 place-items-center rounded-full bg-white/80 text-xs leading-none text-tart-red-dark transition hover:bg-white"
              >
                ×
              </Link>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
