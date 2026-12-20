"use client";

import { useEffect, useState } from "react";
import { applyTheme, getStoredTheme, setTheme, type ThemeName } from "./theme";

/**
 * دکمهٔ تغییر حالت روشن/تاریک پوسته — دارک‌مود پیش‌فرض است و حالت روشن به‌عنوان
 * گزینه کاربر با کلیک انتخاب و در localStorage ذخیره می‌شود. رنگ‌ها فقط از
 * متغیرهای معنایی tokens.css خوانده می‌شوند.
 */
export default function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setLocalTheme] = useState<ThemeName>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLocalTheme(getStoredTheme());
    setReady(true);
  }, []);

  function toggle() {
    const next: ThemeName = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setLocalTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "فعال‌کردن حالت روشن" : "فعال‌کردن حالت تاریک"}
      aria-pressed={theme === "light"}
      title={theme === "dark" ? "حالت روشن" : "حالت تاریک"}
      data-ready={ready ? "true" : "false"}
      className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none ${className}`}
      style={{ color: "var(--m3-on-surface-variant)" }}
    >
      {theme === "dark" ? (
        /* خورشید — رفتن به حالت روشن */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
        </svg>
      ) : (
        /* ماه — برگشتن به حالت تاریک */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <path d="M20 13.2A8.2 8.2 0 1 1 10.8 4a6.6 6.6 0 0 0 9.2 9.2Z" />
        </svg>
      )}
    </button>
  );
}
