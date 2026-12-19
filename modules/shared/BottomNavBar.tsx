"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * نوار ناوبری پایین پوستهٔ موبایل — هم‌خوان با NavigationBar در Material 3:
 * حداکثر ۵ آیتم آیکن + برچسب، نشانگر قرصی روی آیتم فعال با رنگ
 * secondary-container، متن غیرفعال روی on-surface-variant. رنگ‌ها فقط از
 * متغیرهای معنایی tokens.css خوانده می‌شوند.
 */

export interface BottomNavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function BottomNavBar({ items }: { items: BottomNavItem[] }) {
  const pathname = usePathname();
  const visible = items.slice(0, 5); // حداکثر ۵ آیتم، مثل NavigationBar

  return (
    <nav
      aria-label="ناوبری اصلی"
      className="fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-lg"
      style={{
        backgroundColor: "var(--m3-navbar-bg)",
        borderColor: "var(--m3-outline-variant)",
        paddingBottom: "var(--m3-safe-bottom)"
      }}
    >
      <ul
        className="mx-auto grid w-full max-w-3xl items-stretch"
        style={{ height: "var(--m3-navbar-height)", gridTemplateColumns: `repeat(${visible.length}, 1fr)` }}
      >
        {visible.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="group flex w-full flex-col items-center justify-center gap-0.5 px-1 outline-none"
                style={{ color: active ? "var(--m3-on-surface)" : "var(--m3-on-surface-variant)" }}
              >
                <span
                  className="flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none"
                  style={{
                    backgroundColor: active ? "var(--m3-secondary-container)" : "transparent",
                    color: active ? "var(--m3-on-secondary-container)" : "var(--m3-on-surface-variant)"
                  }}
                >
                  {item.icon}
                </span>
                <span
                  className="text-center leading-none"
                  style={{ fontSize: "var(--m3-type-label-medium)" }}
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
