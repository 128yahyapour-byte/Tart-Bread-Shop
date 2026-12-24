"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton({ sessionType, compactOnMobile = false }: { sessionType: "customer" | "admin"; compactOnMobile?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: sessionType })
    });
    router.push(sessionType === "admin" ? "/admin/login" : "/");
    router.refresh();
  }

  const label = sessionType === "admin" ? "خروج از پنل" : "خروج";

  if (compactOnMobile) {
    return (
      <button
        type="button"
        onClick={() => void logout()}
        disabled={busy}
        aria-label={label}
        title={label}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3 text-xs font-bold text-tart-red-dark transition hover:border-tart-red/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40 disabled:opacity-60 sm:px-4"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[18px] w-[18px] sm:hidden">
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
          <path d="M10 8l-4 4 4 4" />
          <path d="M6 12h9" />
        </svg>
        <span className="hidden sm:inline">{busy ? "…" : label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void logout()}
      disabled={busy}
      className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-red-dark transition hover:border-tart-red/40 disabled:opacity-60"
    >
      {busy ? "…" : label}
    </button>
  );
}
