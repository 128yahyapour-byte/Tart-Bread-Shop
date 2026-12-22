"use client";

import { useCallback, useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * فرم‌های جست‌وجو و فیلتر پنل: به‌جای ارسال فرم و ریلود صفحه، با هر تغییر
 * ورودی (با کمی تأخیر برای تایپ) نشانی صفحه را بی‌صدا عوض می‌کند و نتیجه‌ها
 * همان‌جا از سرور تازه می‌شوند — بدون ریلود، بدون دکمهٔ «اعمال» و بدون معطلی.
 * با عوض‌شدن نشانی از بیرون (میان‌برها یا «پاک‌کردن فیلترها»)، مقدار
 * ورودی‌ها هم با نشانی جدید هم‌گام می‌شود.
 */

const TEXT_INPUT_TYPES = new Set(["text", "search", "tel", "email", "url", "number", "password"]);
const TYPING_DELAY_MS = 300;

export default function AdminLiveFilters({
  children,
  className = "flex flex-wrap items-center gap-2"
}: {
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingRef = useRef(false);
  const [isPending, startTransition] = useTransition();
  const searchKey = searchParams.toString();

  const applyNow = useCallback(() => {
    const form = formRef.current;
    if (!form) return;
    const params = new URLSearchParams(window.location.search);
    /* با تغییر فیلتر، صفحه به ۱ برمی‌گردد */
    params.delete("page");
    for (const element of Array.from(form.elements)) {
      const field = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const name = field.name;
      if (!name) continue;
      if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
        if (field.type === "radio") {
          if (field.checked) params.set(name, field.value || "1");
          continue;
        }
        if (field.checked) {
          if (field.value && field.value !== "on") params.set(name, field.value);
          else params.set(name, "1");
        } else {
          params.delete(name);
        }
        continue;
      }
      const value = String(field.value ?? "").trim();
      if (value) params.set(name, value);
      else params.delete(name);
    }
    const query = params.toString();
    const url = query ? `${pathname}?${query}` : pathname;
    typingRef.current = false;
    const current = `${pathname}${window.location.search}`;
    if (url === current) return;
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  }, [pathname, router]);

  const scheduleApply = useCallback(
    (delay: number) => {
      typingRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        applyNow();
      }, delay);
    },
    [applyNow]
  );

  function onChange(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
    if (!target.name) return;
    const typing = target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type);
    if (!typing && timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    scheduleApply(typing ? TYPING_DELAY_MS : 0);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    /* Enter در ورودی‌ها هم فوراً بدون ریلود اعمال می‌شود */
    event.preventDefault();
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    typingRef.current = false;
    applyNow();
  }

  /* هم‌گام‌کردن ورودی‌ها با نشانی تازه: میان‌برهای دید و پاک‌کردن فیلترها */
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    if (typingRef.current) return;
    const params = new URLSearchParams(searchKey);
    for (const element of Array.from(form.elements)) {
      const field = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const name = field.name;
      if (!name) continue;
      if (field instanceof HTMLSelectElement) {
        /* نبودِ پارامتر یعنی گزینهٔ پیش‌فرض (نخستین گزینه) */
        const next = params.get(name) ?? field.options[0]?.value ?? "";
        if (field.value !== next) field.value = next;
        continue;
      }
      if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) {
        const value = params.get(name);
        if (field.type === "checkbox") field.checked = value === "1" || value === "true" || value === field.value;
        else field.checked = value === field.value;
        continue;
      }
      const next = params.get(name) ?? "";
      if (field.value !== next) field.value = next;
    }
  }, [searchKey, pathname]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <form
      ref={formRef}
      onChange={onChange}
      onSubmit={onSubmit}
      aria-busy={isPending}
      className={className}
    >
      {children}
      <span role="status" aria-live="polite" className="sr-only">
        {isPending ? "در حال به‌روزرسانی نتیجه‌ها…" : ""}
      </span>
    </form>
  );
}
