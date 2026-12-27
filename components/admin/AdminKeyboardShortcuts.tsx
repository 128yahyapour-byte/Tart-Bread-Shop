"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./AdminKeyboardShortcuts.module.css";

/**
 * میان‌برهای صفحه‌کلید پنل مدیریت: «گ سپس خ/س/م/ا» برای رفتن به داشبورد،
 * سفارش‌ها، مشتریان و موجودی روزانه. کلید ? فهرست میان‌برها را باز می‌کند.
 * میان‌برهای قدیمی با چیدمان لاتین (g سپس d/o/p/a/s) هم برای سازگاری می‌مانند.
 * میان‌برها بیرون از کادرهای متن و وقتی پنجرهٔ باز دیگری باز است کار نمی‌کنند و
 * با ⌘K / Ctrl+K جست‌وجوی سریع تداخلی ندارند.
 */

interface ShortcutDef {
  prefix: "گ" | "g";
  key: string;
  href: string;
  label: string;
}

const SHORTCUTS: ShortcutDef[] = [
  { prefix: "گ", key: "خ", href: "/admin", label: "امروز نانوایی" },
  { prefix: "گ", key: "س", href: "/admin/orders", label: "سفارش‌ها" },
  { prefix: "گ", key: "م", href: "/admin/customers", label: "مشتری‌ها" },
  { prefix: "گ", key: "ا", href: "/admin/inventory", label: "پخت امروز" },
  { prefix: "g", key: "d", href: "/admin", label: "امروز نانوایی" },
  { prefix: "g", key: "o", href: "/admin/orders", label: "سفارش‌ها" },
  { prefix: "g", key: "p", href: "/admin/bake-board", label: "نان‌های امروز" },
  { prefix: "g", key: "a", href: "/admin/alerts", label: "کارهای فوری امروز" },
  { prefix: "g", key: "s", href: "/admin/reports", label: "گزارش فروش" }
];

const PREFIX_TIMEOUT_MS = 1200;
const TITLE_ID = "admin-shortcuts-title";
const DESCRIPTION_ID = "admin-shortcuts-desc";
export const OPEN_SHORTCUTS_EVENT = "tart-admin-shortcuts-open";

function normalizeKey(value: string) {
  return value.length === 1 ? value.toLowerCase() : value;
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function ShortcutKeys({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[10px] text-tart-muted">
      {keys.map((key, index) => (
        <Fragment key={`${key}-${index}`}>
          {index > 0 && <span>سپس</span>}
          <kbd className="min-w-6 rounded-md border border-tart-charcoal/12 bg-white px-1.5 py-0.5 text-center font-latin text-[11px] font-bold text-tart-charcoal shadow-[0_1px_0_rgba(26,26,26,.06)]">
            {key}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}

function ShortcutRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-tart-cream px-3 py-2">
      <span className="text-xs font-bold text-tart-charcoal">{label}</span>
      <ShortcutKeys keys={keys} />
    </li>
  );
}

export default function AdminKeyboardShortcuts({ hrefs }: { hrefs: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState("");
  const allowed = useMemo(() => new Set(hrefs), [hrefs]);
  const pending = useRef<{ prefix: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const closeHelp = useCallback(() => {
    setOpen(false);
    setHint("");
    const previous = previouslyFocused.current;
    previouslyFocused.current = null;
    if (previous && typeof previous.focus === "function") {
      window.requestAnimationFrame(() => previous.focus());
    }
  }, []);

  const openHelp = useCallback(() => {
    const active = document.activeElement;
    previouslyFocused.current = active instanceof HTMLElement ? active : null;
    pending.current = null;
    clearTimer();
    setHint("");
    setOpen(true);
  }, [clearTimer]);

  useEffect(() => {
    function onOpenRequest() {
      openHelp();
    }
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpenRequest);
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpenRequest);
  }, [openHelp]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 20);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.isComposing) return;

      if (open) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeHelp();
          return;
        }
        if (event.key === "Tab") {
          const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (!focusable || focusable.length === 0) {
            event.preventDefault();
            return;
          }
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isEditableTarget(event.target)) return;

      const key = normalizeKey(event.key);

      if (key === "?" || event.key === "؟") {
        event.preventDefault();
        openHelp();
        return;
      }

      if (key === "گ" || key === "g") {
        pending.current = { prefix: key };
        clearTimer();
        setHint("کلید دوم میان‌بر را بزنید.");
        timer.current = setTimeout(() => {
          pending.current = null;
          timer.current = null;
          setHint("");
        }, PREFIX_TIMEOUT_MS);
        return;
      }

      if (!pending.current) return;
      const prefix = pending.current.prefix;
      pending.current = null;
      clearTimer();
      setHint("");

      const shortcut = SHORTCUTS.find(
        (item) => item.prefix === prefix && normalizeKey(item.key) === key && allowed.has(item.href)
      );
      if (!shortcut) return;
      event.preventDefault();
      router.push(shortcut.href);
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimer();
    };
  }, [allowed, clearTimer, closeHelp, open, openHelp, router]);

  if (!open) {
    return (
      <span className="sr-only" role="status" aria-live="polite">
        {hint}
      </span>
    );
  }

  const persianShortcuts = SHORTCUTS.filter((item) => item.prefix === "گ" && allowed.has(item.href));
  const latinShortcuts = SHORTCUTS.filter((item) => item.prefix === "g" && allowed.has(item.href));

  return (
    <div
      className={`fixed inset-0 z-[75] grid place-items-center bg-tart-charcoal/40 p-4 backdrop-blur-sm ${styles.backdrop}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeHelp();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        aria-describedby={DESCRIPTION_ID}
        className={`max-h-[min(90vh,44rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_16px_48px_rgba(26,26,26,.2)] ${styles.panel}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={TITLE_ID} className="text-sm font-extrabold text-tart-charcoal">
              میان‌برهای صفحه‌کلید پنل
            </h2>
            <p id={DESCRIPTION_ID} className="mt-1 text-[11px] leading-5 text-tart-muted">
              بیرون از کادرهای متن، کلیدها را پشت سر هم بزنید. با Esc یا دکمهٔ بستن، این فهرست بسته می‌شود.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeHelp}
            aria-label="بستن فهرست میان‌برها"
            className="shrink-0 rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red"
          >
            بستن
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <section aria-label="همیشه در دسترس">
            <ul className="space-y-1.5">
              <ShortcutRow keys={["?"]} label="نمایش همین فهرست میان‌برها" />
              <li className="flex items-center justify-between gap-3 rounded-xl bg-tart-cream px-3 py-2">
                <span className="text-xs font-bold text-tart-charcoal">جست‌وجوی سریع پنل</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[10px] text-tart-muted">
                  <kbd className="min-w-6 rounded-md border border-tart-charcoal/12 bg-white px-1.5 py-0.5 text-center font-latin text-[11px] font-bold text-tart-charcoal shadow-[0_1px_0_rgba(26,26,26,.06)]">⌘K</kbd>
                  <span>یا</span>
                  <kbd className="min-w-6 rounded-md border border-tart-charcoal/12 bg-white px-1.5 py-0.5 text-center font-latin text-[11px] font-bold text-tart-charcoal shadow-[0_1px_0_rgba(26,26,26,.06)]">Ctrl+K</kbd>
                </span>
              </li>
            </ul>
          </section>

          {persianShortcuts.length > 0 && (
            <section aria-label="رفتن سریع با صفحه‌کلید فارسی">
              <p className="px-1 pb-1.5 text-[10px] font-bold text-tart-muted">رفتن سریع به بخش‌ها</p>
              <ul className="space-y-1.5">
                {persianShortcuts.map((item) => (
                  <ShortcutRow key={`${item.prefix}-${item.key}`} keys={[item.prefix, item.key]} label={item.label} />
                ))}
              </ul>
            </section>
          )}

          {latinShortcuts.length > 0 && (
            <section aria-label="رفتن سریع با چیدمان لاتین">
              <p className="px-1 pb-1.5 text-[10px] font-bold text-tart-muted">با چیدمان لاتین صفحه‌کلید</p>
              <ul className="space-y-1.5">
                {latinShortcuts.map((item) => (
                  <ShortcutRow key={`${item.prefix}-${item.key}`} keys={[item.prefix, item.key]} label={item.label} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
