"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./AdminMobileNav.module.css";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: string;
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

/** منوی ستون کنار پنل (دسکتاپ) */
export default function AdminNav({ groups }: { groups: AdminNavGroup[] }) {
  return <NavLinks groups={groups} />;
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** منوی گروه‌بندی‌شدهٔ پنل با هایلایت صفحهٔ جاری (aria-current) */
export function NavLinks({ groups }: { groups: AdminNavGroup[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="منوی مدیریت" className="space-y-4">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[10px] font-bold tracking-wide text-admin-sidebar-muted">{group.label}</p>
          <div className="space-y-1">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/50 ${
                    active
                      ? "border-r-2 border-tart-red bg-tart-red/15 text-white"
                      : "text-admin-sidebar-text hover:bg-admin-sidebar-hover hover:text-white"
                  }`}
                >
                  <span aria-hidden="true" className="w-5 shrink-0 text-center">{item.icon}</span>
                  <span className="min-w-0">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/**
 * کشوی منوی موبایل با دکمهٔ همبرگری در هدر؛ بستن با Escape، کلیک بیرون و دکمهٔ بستن.
 * کشو با Portal بیرون از هدر رندر می‌شود تا backdrop-blur هدر که برای عنصرهای
 * position: fixed قاب مرجع می‌سازد، ارتفاع کشو را به قد هدر محدود نکند.
 */
export function AdminMobileNav({ groups, userLabel }: { groups: AdminNavGroup[]; userLabel?: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 30);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="admin-mobile-nav"
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40 lg:hidden"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          aria-hidden="true"
          className="h-4 w-4 shrink-0"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        منو
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          id="admin-mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="منوی مدیریت"
          className={`fixed inset-0 z-[80] flex justify-start bg-tart-charcoal/50 backdrop-blur-sm lg:hidden ${styles.backdrop}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className={`flex h-dvh w-[min(20rem,88vw)] flex-col bg-admin-sidebar-bg shadow-[0_16px_48px_rgba(0,0,0,.35)] ${styles.drawer}`}>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-admin-sidebar-border px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
              <strong className="text-sm text-admin-sidebar-text">منوی مدیریت</strong>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن منو"
                className="min-h-11 rounded-full bg-admin-sidebar-hover px-4 text-xs font-bold text-admin-sidebar-text transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/50"
              >
                بستن ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4" onClick={() => setOpen(false)}>
              <NavLinks groups={groups} />
            </div>
            <div className="shrink-0 border-t border-admin-sidebar-border px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 text-[11px] leading-6 text-admin-sidebar-muted">
              {userLabel && <p className="mb-2 truncate font-bold text-admin-sidebar-text">{userLabel}</p>}
              <Link href="/" className="inline-flex min-h-11 items-center text-admin-sidebar-accent">نمایش سایت ↗</Link>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
