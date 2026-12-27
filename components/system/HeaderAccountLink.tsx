"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * آیکن حساب کاربری در سربرگ: از نشست سرور شروع می‌کند و با هر صفحه نشست را
 * کوتاه و بی‌صدا بررسی می‌کند تا مشتری با کوکی ۱۸۰روزه از همان لحظهٔ ورود
 * شناخته شود و نشانگر «وارد شده» را بالای سایت ببیند.
 */
export default function HeaderAccountLink({
  initialSignedIn,
  initialName = ""
}: {
  initialSignedIn: boolean;
  initialName?: string;
}) {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  const [name, setName] = useState(initialName);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { ok: false }))
      .then((result) => {
        if (!active) return;
        setSignedIn(Boolean(result?.ok));
        setName(typeof result?.name === "string" ? result.name : "");
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [pathname]);

  const displayName = name && name !== "مشتری نان تارت" ? name : "";
  const initial = displayName ? Array.from(displayName.trim())[0] : "";
  const label = signedIn ? (displayName ? `حساب من — ${displayName}` : "حساب من") : "ورود به حساب";

  return (
    <Link
      href={signedIn ? "/account" : "/login"}
      prefetch={true}
      aria-label={label}
      title={label}
      className={`relative inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-control border px-3 transition-colors duration-200 ${
        signedIn
          ? "border-tart-red bg-tart-red text-white shadow-[0_10px_24px_-14px_rgba(217,38,38,.9)] hover:bg-tart-red-dark"
          : "border-tart-line bg-tart-surface text-tart-ink hover:border-tart-accent/40 hover:text-tart-accent-strong"
      }`}
    >
      {signedIn ? (
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center overflow-hidden rounded-full bg-white/18 text-sm font-extrabold leading-none text-white">
          {initial || (
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
              <circle cx="12" cy="15.5" r="3.5" />
              <path d="M12 8.2c-2.1 0-3.8-1.6-3.8-3.6S9.9 1 12 1s3.8 1.6 3.8 3.6S14.1 8.2 12 8.2Z" />
            </svg>
          )}
        </span>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
          <path d="M14 3h3.5A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5H14" />
          <path d="M9 16.5 13.5 12 9 7.5" />
          <path d="M13.5 12H3.5" />
        </svg>
      )}
      {signedIn && (
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-tart-cream bg-tart-green" />
      )}
      <span className="hidden max-w-28 truncate text-xs font-bold xl:inline">
        {signedIn ? displayName || "حساب من" : "ورود"}
      </span>
    </Link>
  );
}
