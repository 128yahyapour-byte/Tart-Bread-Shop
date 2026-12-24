"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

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
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors ${
                    active
                      ? "border-r-2 border-tart-red bg-tart-red/15 text-white"
                      : "text-admin-sidebar-text hover:bg-admin-sidebar-hover hover:text-white"
                  }`}
                >
                  <span aria-hidden="true" className="w-5 text-center">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** کشوی منوی موبایل با دکمهٔ همبرگری در هدر؛ بستن با Escape و کلیک بیرون */
export function AdminMobileNav({ groups }: { groups: AdminNavGroup[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="admin-mobile-nav"
        className="inline-flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-2 text-xs font-bold text-tart-charcoal lg:hidden"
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
      {open && (
        <div
          id="admin-mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="منوی مدیریت"
          className="fixed inset-0 z-[60] bg-tart-charcoal/40 backdrop-blur-sm lg:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="h-full w-72 max-w-[85%] overflow-y-auto bg-admin-sidebar-bg p-4">
            <div className="mb-4 flex items-center justify-between border-b border-admin-sidebar-border pb-3">
              <strong className="text-sm text-admin-sidebar-text">منوی مدیریت</strong>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن منو"
                className="rounded-full bg-admin-sidebar-hover px-3 py-1.5 text-xs font-bold text-admin-sidebar-text"
              >
                بستن ×
              </button>
            </div>
            <div onClick={() => setOpen(false)}>
              <NavLinks groups={groups} />
            </div>
            <div className="mt-4 border-t border-admin-sidebar-border pt-3 text-[11px] text-admin-sidebar-muted">
              <Link href="/" className="text-admin-sidebar-accent">نمایش سایت ↗</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
