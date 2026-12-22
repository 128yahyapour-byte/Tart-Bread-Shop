"use client";


"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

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
          <p className="mb-1.5 px-3 text-[10px] font-bold tracking-wide text-[#8f8477]">{group.label}</p>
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
                      : "text-[#cabfb0] hover:bg-white/6 hover:text-white"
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

/** کشوی منوی موبایل با دکمهٔ ☰ در هدر؛ بستن با Escape و کلیک بیرون */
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
        className="rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-2 text-xs font-bold text-tart-charcoal lg:hidden"
      >
        ☰ منو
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
          <div className="h-full w-72 max-w-[85%] overflow-y-auto bg-tart-charcoal p-4">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <strong className="text-sm text-white">منوی مدیریت</strong>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن منو"
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white"
              >
                بستن ×
              </button>
            </div>
            <div onClick={() => setOpen(false)}>
              <NavLinks groups={groups} />
            </div>
            <div className="mt-4 border-t border-white/10 pt-3 text-[11px] text-[#a99e90]">
              <Link href="/" className="text-[#f2b0b0]">نمایش سایت ↗</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
