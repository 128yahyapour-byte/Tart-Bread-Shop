/**
 * تم پوستهٔ تازه: دارک‌مود پیش‌فرض، حالت روشن گزینه‌ای.
 * رنگ‌ها فقط از طریق متغیرهای معنایی در tokens.css خوانده می‌شوند؛ این ماژول
 * فقط data-theme را روی <html> تنظیم می‌کند و در آینده با Dynamic Color
 * جایگزین‌پذیر است (کافی است مقادیر متغیرها عوض شوند).
 */

export type ThemeName = "dark" | "light";

export const DEFAULT_THEME: ThemeName = "dark";
export const THEME_STORAGE_KEY = "tart-theme";

/** خواندن ترجیح ذخیره‌شده (فقط مرورگر) */
export function getStoredTheme(): ThemeName {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** اعمال تم روی سند */
export function applyTheme(theme: ThemeName): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
}

/** تغییر تم و ذخیرهٔ آن؛ دارک‌مود پیش‌فرض می‌ماند مگر کاربر روشن را برگزیند */
export function setTheme(theme: ThemeName): void {
  applyTheme(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* ذخیره‌سازی اختیاری است */
  }
}
