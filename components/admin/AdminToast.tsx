"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * اعلان یکدست پنل مدیریت: بازخورد موفق/خطای هر اقدام به‌صورت یک اعلان کوچک
 * بالا-وسط — سبز برای موفقیت و سرخ برای خطا — که پس از ۴ ثانیه خودش بسته
 * می‌شود و با کلیک هم بسته می‌شود. اعلان موفق می‌تواند دکمهٔ «برگردان» داشته
 * باشد؛ در این حالت ۵ ثانیه می‌ماند و کلیک روی آن همان اقدام را معکوس می‌کند.
 * مصرف: `import { showAdminToast } from "@/components/admin/AdminToast";`
 * `showAdminToast("ok", "ذخیره شد.");`
 * میزبان اعلان در ریشهٔ پنل (layout) با <AdminToastHost /> سوار می‌شود.
 */

export type AdminToastType = "ok" | "err";

export type AdminToastOptions = {
  /** برچسب دکمهٔ اقدام داخل اعلان، مانند «برگردان» */
  actionLabel?: string;
  /** کاری که با کلیک روی دکمهٔ اقدام انجام می‌شود */
  onAction?: () => void | Promise<void>;
  /** مدت نمایش به میلی‌ثانیه؛ پیش‌فرض ۴ ثانیه و با دکمهٔ اقدام ۵ ثانیه */
  durationMs?: number;
};

const REQUEST_EVENT = "tart-admin-toast-request";
const AUTO_DISMISS_MS = 4000;
const UNDO_DISMISS_MS = 5000;
const MAX_VISIBLE = 3;

interface ToastMessage {
  id: number;
  type: AdminToastType;
  text: string;
  actionLabel?: string;
  durationMs: number;
}

let nextToastId = 1;

/** نمایش اعلان موفق («ok») یا خطا («err») با متن فارسی همین اقدام */
export function showAdminToast(type: AdminToastType, text: string, options: AdminToastOptions = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: { type, text, ...options } }));
}

/** اعلان موفق با دکمهٔ «برگردان» که ۵ ثانیه باز می‌ماند */
export function showUndoToast(text: string, onUndo: () => void | Promise<void>) {
  showAdminToast("ok", text, { actionLabel: "برگردان", onAction: onUndo, durationMs: UNDO_DISMISS_MS });
}

export default function AdminToastHost() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const actions = useRef<Map<number, () => void | Promise<void>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    actions.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    function onRequest(event: Event) {
      const detail = (event as CustomEvent<{ type: AdminToastType; text: string } & AdminToastOptions>).detail;
      if (!detail?.text) return;
      const id = nextToastId++;
      const actionLabel =
        typeof detail.actionLabel === "string" && detail.actionLabel.trim() ? detail.actionLabel.trim() : undefined;
      const durationMs =
        typeof detail.durationMs === "number" && detail.durationMs > 0
          ? detail.durationMs
          : actionLabel
            ? UNDO_DISMISS_MS
            : AUTO_DISMISS_MS;
      if (actionLabel && typeof detail.onAction === "function") actions.current.set(id, detail.onAction);
      setToasts((current) => {
        // تکرار همان پیام نوبت را تازه می‌کند و صف بیش از سه اعلان نمی‌گیرد
        const withoutSame = current.filter(
          (toast) => !(toast.text === detail.text && toast.type === detail.type)
        );
        return [...withoutSame, { id, type: detail.type, text: detail.text, actionLabel, durationMs }].slice(-MAX_VISIBLE);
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
          setTimeout(() => dismiss(toast.id), toast.durationMs)
        );
      }
    });
  }, [toasts, dismiss]);

  useEffect(() => {
    const pending = timers.current;
    const pendingActions = actions.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pendingActions.clear();
    };
  }, []);

  async function runAction(toast: ToastMessage) {
    const action = actions.current.get(toast.id);
    dismiss(toast.id);
    if (!action) return;
    try {
      await action();
    } catch {
      showAdminToast("err", "برگردان انجام نشد؛ دوباره تلاش کنید.");
    }
  }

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
          {toast.actionLabel && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void runAction(toast);
              }}
              className="ms-auto shrink-0 self-center rounded-full bg-white/25 px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
