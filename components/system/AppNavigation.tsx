"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const STORE_WARM_ROUTES = ["/products", "/cart", "/track", "/b2b", "/blog"];
const ADMIN_WARM_ROUTES = ["/admin/orders", "/admin/products", "/admin/customers", "/admin/bake-board", "/admin/alerts"];
const SKIP_PREFETCH_PREFIXES = ["/api/", "/_next/", "/content/", "/favicon", "/manifest", "/sw.js", "/offline"];

type NavigatorWithConnection = Navigator & {
  connection?: { saveData?: boolean; effectiveType?: string };
};

function isInternalHref(href: string | null): string | null {
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  if (SKIP_PREFETCH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return null;
  return `${url.pathname}${url.search}`;
}

function NavigationRuntime() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;
  const [busy, setBusy] = useState(false);
  const busyTimerRef = useRef<number | null>(null);
  const pageTimerRef = useRef<number | null>(null);
  const lastRouteKeyRef = useRef(routeKey);
  const prefetchedRef = useRef<Set<string>>(new Set());

  /* نوار باریک بالای صفحه: همان لحظهٔ لمس پیوند ظاهر می‌شود و با رسیدن صفحهٔ تازه محو می‌شود */
  useEffect(() => {
    function clearBusyTimer() {
      if (busyTimerRef.current) {
        window.clearTimeout(busyTimerRef.current);
        busyTimerRef.current = null;
      }
    }

    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-progress")) return;
      const destination = isInternalHref(anchor.getAttribute("href"));
      if (!destination) return;
      if (destination === `${window.location.pathname}${window.location.search}`) return;

      setBusy(true);
      clearBusyTimer();
      busyTimerRef.current = window.setTimeout(() => {
        setBusy(false);
        busyTimerRef.current = null;
      }, 12000);
    }

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearBusyTimer();
    };
  }, []);

  /* پایان نوار و ورود نرم محتوای صفحهٔ تازه؛ هدر، فوتر و نوار پایین دست‌نخورده می‌مانند */
  useEffect(() => {
    if (lastRouteKeyRef.current === routeKey) return;
    lastRouteKeyRef.current = routeKey;
    setBusy(false);
    if (busyTimerRef.current) {
      window.clearTimeout(busyTimerRef.current);
      busyTimerRef.current = null;
    }
    const main = document.querySelector("main");
    if (main) {
      main.classList.remove("tart-page-enter");
      void main.offsetWidth;
      main.classList.add("tart-page-enter");
      if (pageTimerRef.current) window.clearTimeout(pageTimerRef.current);
      pageTimerRef.current = window.setTimeout(() => main.classList.remove("tart-page-enter"), 280);
    }
  }, [routeKey]);

  useEffect(() => {
    return () => {
      if (pageTimerRef.current) window.clearTimeout(pageTimerRef.current);
    };
  }, []);

  /* پیش‌بارگیری کامل مسیرها: با نزدیک‌شدن نشانگر یا لمس پیوند و در زمان بی‌کاری مرورگر */
  useEffect(() => {
    const connection = (navigator as NavigatorWithConnection).connection;
    const saveData = Boolean(connection?.saveData);
    const slowNetwork = typeof connection?.effectiveType === "string" && /(^|-)(2g|slow-2g)$/.test(connection.effectiveType);

    function prefetch(rawHref: string | null) {
      const destination = isInternalHref(rawHref);
      if (!destination) return;
      if (destination === `${window.location.pathname}${window.location.search}`) return;
      if (prefetchedRef.current.has(destination)) return;
      if (prefetchedRef.current.size >= 80) return;
      prefetchedRef.current.add(destination);
      try {
        router.prefetch(destination);
      } catch {
        prefetchedRef.current.delete(destination);
      }
    }

    function onIntent(event: Event) {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-prefetch")) return;
      prefetch(anchor.getAttribute("href"));
    }

    document.addEventListener("pointerover", onIntent, { passive: true, capture: true });
    document.addEventListener("touchstart", onIntent, { passive: true, capture: true });
    document.addEventListener("focusin", onIntent, true);

    let idleId: number | null = null;
    let warmTimer: number | null = null;
    const timers: number[] = [];
    function warmRoutes() {
      if (saveData || slowNetwork) return;
      const routes = window.location.pathname.startsWith("/admin") ? ADMIN_WARM_ROUTES : STORE_WARM_ROUTES;
      routes.forEach((route, index) => {
        timers.push(window.setTimeout(() => prefetch(route), 450 + index * 280));
      });
    }

    const idleCallback = (
      window as typeof window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    if (typeof idleCallback === "function") {
      idleId = idleCallback(warmRoutes, { timeout: 2200 });
    } else {
      warmTimer = window.setTimeout(warmRoutes, 900);
    }

    return () => {
      document.removeEventListener("pointerover", onIntent, true);
      document.removeEventListener("touchstart", onIntent, true);
      document.removeEventListener("focusin", onIntent, true);
      if (idleId !== null && "cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      if (warmTimer) window.clearTimeout(warmTimer);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [pathname, router]);

  return (
    <div
      className={`tart-nav-progress${busy ? " is-active" : ""}`}
      role="progressbar"
      aria-label="در حال باز کردن صفحه"
      aria-hidden={busy ? undefined : true}
    >
      <span />
    </div>
  );
}

/** تجربهٔ ناوبری اپ‌مانند مشترک همهٔ صفحه‌ها: نوار پیشرفت، پیش‌بارگیری و ورود نرم صفحه */
export default function AppNavigation() {
  return (
    <Suspense fallback={null}>
      <NavigationRuntime />
    </Suspense>
  );
}
