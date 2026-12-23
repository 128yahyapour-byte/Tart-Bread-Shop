"use client";

import { useEffect, useState } from "react";

/**
 * تأیید مشترک پنل مدیریت: جایگزین window.confirm بومی مرورگر.
 * مصرف: `import { confirmAction } from "@/components/admin/AdminConfirm";`
 * `if (!(await confirmAction({ description: "این مورد حذف شود؟" }))) return;`
 * کارت تأیید در ریشهٔ پنل (layout) با <AdminConfirmHost /> سوار می‌شود.
 */

interface ConfirmRequest {
  title?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ResolvedRequest = ConfirmRequest & { resolve: (value: boolean) => void };

const REQUEST_EVENT = "tart-admin-confirm-request";

/** پرسش تأیید فارسی‌زبان و هم‌طراز پنل؛ true یعنی کاربر تأیید کرد */
export async function confirmAction(options: ConfirmRequest | string): Promise<boolean> {
  const request: ConfirmRequest = typeof options === "string" ? { description: options } : options;
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: { ...request, resolve } }));
  });
}

export default function AdminConfirmHost() {
  const [request, setRequest] = useState<ResolvedRequest | null>(null);

  useEffect(() => {
    function onRequest(event: Event) {
      setRequest((event as CustomEvent<ResolvedRequest>).detail);
    }
    window.addEventListener(REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(REQUEST_EVENT, onRequest);
  }, []);

  useEffect(() => {
    if (!request) return;
    const current = request;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        current.resolve(false);
        setRequest(null);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [request]);

  if (!request) return null;
  const confirmed = request;

  function answer(ok: boolean) {
    confirmed.resolve(ok);
    setRequest(null);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={request.title ?? "تأیید اقدام"}
      className="fixed inset-0 z-[70] grid place-items-center bg-tart-charcoal/40 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) answer(false);
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_16px_48px_rgba(26,26,26,.2)]">
        <p className="text-sm font-extrabold text-tart-charcoal">{request.title ?? "تأیید اقدام"}</p>
        <p className="mt-2 whitespace-pre-line text-xs leading-6 text-tart-muted">{request.description}</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => answer(true)}
            className="flex-1 rounded-xl bg-tart-red px-4 py-3 text-xs font-bold text-white transition hover:bg-tart-red-dark"
          >
            {request.confirmLabel ?? "بله، انجام شود"}
          </button>
          <button
            type="button"
            onClick={() => answer(false)}
            className="flex-1 rounded-xl border border-tart-charcoal/12 px-4 py-3 text-xs font-bold text-tart-charcoal transition hover:bg-tart-cream"
          >
            {request.cancelLabel ?? "انصراف"}
          </button>
        </div>
      </div>
    </div>
  );
}
