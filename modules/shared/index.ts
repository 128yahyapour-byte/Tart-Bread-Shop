/**
 * ماژول Shared — منطق و پوستهٔ مشترک بین Shop و Content.
 * هر دو ماژول دیگر فقط از اینجا توکن‌های طراحی، تم، پوستهٔ موبایل و ابزارهای
 * اعداد فارسی و تاریخ جلالی می‌خوانند؛ هیچ وابستگی به ماژول Shop یا Content.
 * توکن‌ها: tokens.css (CSS Variables) و tokens.json (نسخهٔ ماشینی).
 * نگاشت به Compose: COMPOSE-MAPPING.md
 */

export { default as AppShell } from "./AppShell";
export { default as AppHeader } from "./AppHeader";
export { default as BottomNavBar } from "./BottomNavBar";
export type { BottomNavItem } from "./BottomNavBar";
export { default as ThemeInit } from "./ThemeInit";
export { default as ThemeToggle } from "./ThemeToggle";
export { DEFAULT_THEME, THEME_STORAGE_KEY, applyTheme, getStoredTheme, setTheme, type ThemeName } from "./theme";

/* اعداد فارسی و تاریخ جلالی — پشتیبانی کامل مشترک */
export { formatJalali, toJalali, toGregorian, jalaliMonths, isJalaliLeap } from "@/lib/jalali";
export { faNumber, formatToman } from "@/lib/money";
