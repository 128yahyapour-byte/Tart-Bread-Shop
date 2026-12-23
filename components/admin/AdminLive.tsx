"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type Dispatch,
  type ReactNode,
  type SetStateAction
} from "react";
import { useRouter } from "next/navigation";

/**
 * به‌روزرسانی زندهٔ پنل مدیریت: بدون ریلود صفحه و بدون معطلی.
 *
 * - هر چند ثانیه (فقط وقتی زبانهٔ مرورگر دیده می‌شود) داده‌های صفحهٔ جاری را
 *   از سرور تازه می‌کند (router.refresh)؛ بدون بستن صفحه، بدون پرش اسکرول و
 *   با نگه‌داشتن ورودی‌ها و حالت کلاینت.
 * - رویداد «tart-admin-live» را برای بخش‌هایی که خودشان از API می‌خوانند
 *   (ضایعات، آرد، کیفیت، صندوق، ظرفیت تحویل…) می‌فرستد تا آن‌ها هم بی‌صدا
 *   تازه شوند.
 * - با بازگشت به زبانه، بازگشت اتصال یا اعلام تغییر داده، بی‌درنگ تازه می‌شود.
 * - نوار باریک بالای صفحه و نشان «به‌روزرسانی زنده» بدون اینکه جلوی کار کاربر
 *   را بگیرد، وضعیت تازه‌سازی را نشان می‌دهند.
 */

export const ADMIN_LIVE_EVENT = "tart-admin-live";
export const ADMIN_DATA_CHANGED_EVENT = "tart-admin-data-changed";
const LIVE_INTERVAL_MS = 6000;
const REFRESH_GUARD_MS = 2000;

type AdminLiveContextValue = {
  tick: number;
  lastUpdated: number | null;
  refreshing: boolean;
  refreshNow: (force?: boolean) => void;
};

const AdminLiveContext = createContext<AdminLiveContextValue | null>(null);

/** اعلام تغییر داده از هر بخش پنل: بلافاصله همه‌چیز تازه می‌شود */
export function notifyAdminDataChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ADMIN_DATA_CHANGED_EVENT));
}

export function useAdminLive() {
  return useContext(AdminLiveContext);
}

/** شمارندهٔ تازه‌سازی زنده برای بخش‌هایی که خودشان از API می‌خوانند */
export function useAdminLiveTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    function onLive() {
      setTick((value) => value + 1);
    }
    window.addEventListener(ADMIN_LIVE_EVENT, onLive);
    return () => window.removeEventListener(ADMIN_LIVE_EVENT, onLive);
  }, []);
  return tick;
}

/**
 * اجرای یک تابع (معمولاً خواندن بی‌صدای همان API) در هر تازه‌سازی زنده،
 * بازگشت به زبانه و بازگشت اتصال.
 */
export function useAdminLiveEffect(callback: () => void) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  });
  useEffect(() => {
    function run() {
      saved.current();
    }
    function onVisible() {
      if (document.visibilityState === "visible") run();
    }
    window.addEventListener(ADMIN_LIVE_EVENT, run);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(ADMIN_LIVE_EVENT, run);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}

/**
 * هم‌گام‌کردن حالت کلاینت با دادهٔ تازهٔ سرور: تا وقتی دادهٔ سرور عوض نشده
 * حالت محلی (مثل تغییرات کاربر) دست‌نخورده می‌ماند و با رسیدن دادهٔ تازه
 * (پس از تازه‌سازی زنده) مقدار جدید جایگزین می‌شود.
 */
export function useLiveData<T>(value: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(value);
  const signature = useMemo(() => {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }, [value]);
  const last = useRef(signature);
  useEffect(() => {
    if (signature === last.current) return;
    last.current = signature;
    setState(value);
  }, [signature, value]);
  return [state, setState];
}

export default function AdminLiveProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [tick, setTick] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  const tickRef = useRef(0);
  const lastRef = useRef(0);
  const inFlightRef = useRef(false);

  const refreshNow = useCallback(
    (force = false) => {
      if (typeof window === "undefined" || typeof document === "undefined") return;
      if (!force && document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastRef.current < REFRESH_GUARD_MS) return;
      if (inFlightRef.current) return;
      lastRef.current = now;
      inFlightRef.current = true;

      const nextTick = tickRef.current + 1;
      tickRef.current = nextTick;
      setTick(nextTick);
      setLastUpdated(now);
      try {
        window.dispatchEvent(new CustomEvent(ADMIN_LIVE_EVENT, { detail: { tick: nextTick } }));
      } catch {
        // رویداد فقط برای بخش‌های خودخوان است؛ نبودنش نباید تازه‌سازی را متوقف کند.
      }
      startTransition(() => {
        router.refresh();
      });
      window.setTimeout(() => {
        inFlightRef.current = false;
      }, 1200);
    },
    [router]
  );

  useEffect(() => {
    const timer = window.setInterval(() => refreshNow(), LIVE_INTERVAL_MS);
    function onVisible() {
      if (document.visibilityState === "visible") refreshNow(true);
    }
    function onFocus() {
      refreshNow();
    }
    function onOnline() {
      refreshNow(true);
    }
    function onDataChanged() {
      refreshNow(true);
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener(ADMIN_DATA_CHANGED_EVENT, onDataChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener(ADMIN_DATA_CHANGED_EVENT, onDataChanged);
    };
  }, [refreshNow]);

  const value = useMemo<AdminLiveContextValue>(
    () => ({ tick, lastUpdated, refreshing: isPending, refreshNow }),
    [tick, lastUpdated, isPending, refreshNow]
  );

  return (
    <AdminLiveContext.Provider value={value}>
      {isPending ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 animate-pulse bg-tart-red/70"
        />
      ) : null}
      {children}
    </AdminLiveContext.Provider>
  );
}

/** نشان کوچک «به‌روزرسانی زنده» در نوار بالای پنل؛ با کلیک بی‌درنگ تازه می‌کند */
export function AdminLiveIndicator() {
  const live = useAdminLive();
  if (!live) return null;
  const time = live.lastUpdated
    ? new Intl.DateTimeFormat("fa-IR", {
        timeZone: "Asia/Tehran",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      }).format(new Date(live.lastUpdated))
    : null;

  return (
    <button
      type="button"
      onClick={() => live.refreshNow(true)}
      title={time ? `به‌روزرسانی خودکار روشن است؛ آخرین به‌روزرسانی ${time}` : "به‌روزرسانی خودکار روشن است"}
      aria-label="به‌روزرسانی زندهٔ پنل"
      className="hidden items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3 py-2 text-[10px] font-bold text-tart-muted transition hover:border-tart-green/40 hover:text-tart-green sm:inline-flex"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${live.refreshing ? "animate-pulse bg-tart-gold" : "bg-tart-green"}`}
      />
      {live.refreshing ? "در حال تازه‌سازی…" : "به‌روزرسانی زنده"}
    </button>
  );
}
