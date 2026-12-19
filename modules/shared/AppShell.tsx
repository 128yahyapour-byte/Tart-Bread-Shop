import type { ReactNode } from "react";
import AppHeader from "./AppHeader";
import BottomNavBar, { type BottomNavItem } from "./BottomNavBar";

/**
 * پوستهٔ پایهٔ موبایل: هدر چسبان با بلور و shrinking، پس‌زمینه با میکرو-بافت
 * دانهٔ بسیار ظریف، و نوار ناوبری پایین M3 با حداکثر ۵ آیتم. همهٔ رنگ‌ها از
 * متغیرهای معنایی tokens.css خوانده می‌شوند. صفحه‌های تازهٔ ماژول Shop و
 * Content با همین پوسته بالا می‌آیند.
 */
export default function AppShell({
  headerLeading,
  headerTitle,
  headerActions,
  navItems,
  contentClassName = "",
  children
}: {
  headerLeading?: ReactNode;
  headerTitle?: ReactNode;
  headerActions?: ReactNode;
  navItems?: BottomNavItem[];
  contentClassName?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="m3-grain relative min-h-[100dvh]"
      style={{ backgroundColor: "var(--m3-background)", color: "var(--m3-on-surface)" }}
    >
      <AppHeader leading={headerLeading} title={headerTitle} actions={headerActions} />
      <main className={`mx-auto w-full max-w-3xl px-4 ${contentClassName}`}>{children}</main>
      {navItems?.length ? (
        <div style={{ height: "calc(var(--m3-navbar-height) + var(--m3-safe-bottom))" }} aria-hidden="true" />
      ) : null}
      {navItems?.length ? <BottomNavBar items={navItems} /> : null}
    </div>
  );
}
