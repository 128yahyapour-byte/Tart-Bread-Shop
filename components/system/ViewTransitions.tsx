"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => unknown;
};

/**
 * انتقال پیوسته میان صفحهٔ محصول و سبد خرید با View Transitions API.
 * فقط پیوندهایی که data-view-transition دارند با این مسیر جابه‌جا می‌شوند؛
 * در مرورگرهای بدون پشتیبانی یا با prefers-reduced-motion، پیوند عادی کار می‌کند.
 */
export default function ViewTransitions() {
  const router = useRouter();
  const pathname = usePathname();
  const pending = useRef<{ resolve: () => void } | null>(null);

  useEffect(() => {
    if (!pending.current) return;
    const done = pending.current;
    pending.current = null;
    // صبر برای پخش چیدمان صفحهٔ تازه، سپس عکس‌برداری برای انتقال
    requestAnimationFrame(() => requestAnimationFrame(() => done.resolve()));
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[data-view-transition]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (href === window.location.pathname || href === `${window.location.pathname}${window.location.search}`) return;

      const doc = document as ViewTransitionDocument;
      if (typeof doc.startViewTransition !== "function") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      event.preventDefault();
      doc.startViewTransition(() => {
        router.push(href);
        return new Promise<void>((resolve) => {
          pending.current = { resolve };
          // اگر مسیریابی به هر دلیلی کامل نشد، انتقال را رها کن
          window.setTimeout(() => {
            if (pending.current?.resolve === resolve) {
              pending.current = null;
              resolve();
            }
          }, 2500);
        });
      });
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
