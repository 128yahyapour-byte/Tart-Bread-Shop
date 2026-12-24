"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "tart-admin-theme";
type AdminTheme = "light" | "dark";

function storedTheme(): AdminTheme | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): AdminTheme {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: AdminTheme) {
  document.documentElement.setAttribute("data-admin-theme", theme);
}

/**
 * کلید تغییر تم پنل مدیریت: انتخاب در localStorage ذخیره می‌شود و اگر انتخابی
 * نباشد، پیش‌فرض سیستم (روشن/تاریک) پیروی می‌شود. فقط روی پوستهٔ پنل
 * (admin-shell) اثر دارد و فروشگاه را تغییر نمی‌دهد.
 */
export default function AdminThemeToggle() {
  const [theme, setTheme] = useState<AdminTheme | null>(null);

  useEffect(() => {
    const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    const initial: AdminTheme = storedTheme() ?? (media?.matches ? "dark" : "light");
    applyTheme(initial);
    setTheme(initial);

    function onChange(event: MediaQueryListEvent) {
      if (storedTheme()) return;
      const next: AdminTheme = event.matches ? "dark" : "light";
      applyTheme(next);
      setTheme(next);
    }
    if (media) media.addEventListener("change", onChange);
    return () => {
      if (media) media.removeEventListener("change", onChange);
    };
  }, []);

  function toggle() {
    const current = theme ?? (storedTheme() ?? systemTheme());
    const next: AdminTheme = current === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* اگر ذخیره نشد، تم همین تب عوض می‌شود */
    }
    applyTheme(next);
    setTheme(next);
  }

  const dark = theme !== "light";
  const label =
    theme === null
      ? "تغییر حالت روشن و تاریک پنل"
      : dark
        ? "فعال‌کردن حالت روشن پنل"
        : "فعال‌کردن حالت تاریک پنل";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={theme === "dark"}
      title={theme === null ? "حالت روشن/تاریک" : dark ? "حالت روشن" : "حالت تاریک"}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40"
    >
      {dark ? (
        /* خورشید — رفتن به حالت روشن */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className="h-5 w-5">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
        </svg>
      ) : (
        /* ماه — رفتن به حالت تاریک */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <path d="M20 13.2A8.2 8.2 0 1 1 10.8 4a6.6 6.6 0 0 0 9.2 9.2Z" />
        </svg>
      )}
    </button>
  );
}
