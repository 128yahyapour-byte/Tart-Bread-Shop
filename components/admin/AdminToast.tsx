"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * اعلان یکدست پنل مدیریت: بازخورد موفق/خطای هر اقدام به‌صورت یک اعلان کوچک
 * بالا-وسط — سبز برای موفقیت و سرخ برای خطا — که پس از ۴ ثانیه خودش بسته
 * می‌شود و با کلیک هم بسته می‌شود.
 * مصرف: `import { showAdminToast } from "@/components/admin/AdminToast";`
 * `showAdminToast("ok", "ذخیره شد.");`
 * میزبان اعلان در ریشهٔ پنل (layout) با <AdminToastHost /> سوار می‌شود.
 */

export type AdminToastType = "ok" | "err";

const REQUEST_EVENT = "tart-admin-toast-request";
const AUTO_DISMISS_MS = 4000;
const MAX_VISIBLE = 3;

interface ToastMessage {
  id: number;
  type: AdminToastType;
  text: string;
}

let nextToastId = 1;

/** نمایش اعلان موفق («ok») یا خطا («err») با متن فارسی همین اقدام */
export function showAdminToast(type: AdminToastType, text: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: { type, text } }));
}

export default function AdminToastHost() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    function onRequest(event: Event) {
      const detail = (event as CustomEvent<{ type: AdminToastType; text: string }>).detail;
      if (!detail?.text) return;
      const id = nextToastId++;
      setToasts((current) => {
        // تکرار همان پیام نوبت را تازه می‌کند و صف بیش از سه اعلان نمی‌گیرد
        const withoutSame = current.filter(
          (toast) => !(toast.text === detail.text && toast.type === detail.type)
        );
        return [...withoutSame, { id, type: detail.type, text: detail.text }].slice(-MAX_VISIBLE);
      });
    }
    window.addEventListener(REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(REQUEST_EVENT, onRequest);
  }, []);

  useEffect(() => {
    toasts.forEach((toast) => {
      if (!timers.current.has(toast.id)) {
        timers.current.set(
          toast.id,
          setTimeout(() => dismiss(toast.id), AUTO_DISMISS_MS)
        );
      }
    });
  }, [toasts, dismiss]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="admin-toast fixed inset-x-0 top-20 z-[80] flex flex-col items-center gap-2 px-4"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          onClick={() => dismiss(toast.id)}
          className={`admin-toast-item flex w-full max-w-md cursor-pointer items-start gap-2 rounded-xl px-4 py-3 text-xs font-extrabold leading-6 text-white shadow-[0_12px_32px_rgba(26,26,26,.25)] ${
            toast.type === "ok" ? "bg-tart-green" : "bg-tart-red"
          }`}
        >
          <span aria-hidden="true" className="mt-px shrink-0">
            {toast.type === "ok" ? "✓" : "✕"}
          </span>
          <span className="whitespace-pre-line">{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
