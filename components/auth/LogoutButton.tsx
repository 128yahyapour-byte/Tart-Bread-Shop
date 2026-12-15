"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton({ sessionType }: { sessionType: "customer" | "admin" }) {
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

  return (
    <button
      type="button"
      onClick={() => void logout()}
      disabled={busy}
      className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-red-dark transition hover:border-tart-red/40 disabled:opacity-60"
    >
      {busy ? "…" : sessionType === "admin" ? "خروج از پنل" : "خروج"}
    </button>
  );
}
