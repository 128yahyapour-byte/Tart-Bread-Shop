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
  const label = signedIn ? (displayName ? `حساب من — ${displayName}` : "حساب من") : "ورود به حساب";

  return (
    <Link
      href={signedIn ? "/account" : "/login"}
      aria-label={label}
      title={label}
      className={`relative inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-control border px-3 transition-colors duration-200 ${
        signedIn
          ? "border-tart-red/35 bg-tart-red/8 text-tart-red-dark hover:border-tart-red/60"
          : "border-tart-line bg-tart-surface text-tart-ink hover:border-tart-accent/40 hover:text-tart-accent-strong"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20c1.2-3.5 4-5.5 7.5-5.5s6.3 2 7.5 5.5" />
      </svg>
      {signedIn && (
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-tart-cream bg-tart-green" />
      )}
      <span className="hidden max-w-28 truncate text-xs font-bold xl:inline">
        {signedIn ? displayName || "حساب من" : "ورود"}
      </span>
    </Link>
  );
}
