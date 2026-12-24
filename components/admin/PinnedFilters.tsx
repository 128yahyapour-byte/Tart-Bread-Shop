"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { showAdminToast } from "@/components/admin/AdminToast";

/**
 * فیلترهای پین‌شدهٔ فهرست‌های پنل: دکمهٔ پین کنار «کپی لینک این فیلتر» ترکیب
 * فعلی فیلترها را با نامی کوتاه فارسی ذخیره می‌کند و چیپ‌های یک‌کلیکه آن‌ها
 * بالای میان‌برهای دید نشسته است. ذخیره فقط در localStorage همان مرورگر و
 * محدود به همان کاربر پنل است؛ حداکثر ۸ پین و پیش‌فرض‌های سودمند از اول موجودند.
 */

export type PinnedFilter = { id: string; name: string; href: string };

const REQUEST_EVENT = "tart-admin-pin-request";
const MAX_PINS = 8;

interface PinRequest {
  list: string;
  userKey: string;
  currentHref: string;
}

/** باز کردن فرم نام‌گذاری پین برای همین ترکیب فیلترها */
export function openPinNaming(options: PinRequest) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: options }));
}

function storageKey(list: string, userKey: string): string {
  return `tart-admin-pinned:${list}:${userKey}`;
}

/** نشانی پین بدون شمارهٔ صفحه؛ برای ذخیره و مقایسهٔ فعال‌بودن */
function stripPage(href: string): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.delete("page");
  const cleaned = params.toString();
  return cleaned ? `${path}?${cleaned}` : path;
}

function filterSignature(href: string): string {
  const [path, query = ""] = stripPage(href).split("?");
  const params = new URLSearchParams(query ?? "");
  params.sort();
  return `${path}?${params.toString()}`;
}

function readPins(key: string): PinnedFilter[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const pins = parsed.filter(
      (entry): entry is PinnedFilter =>
        Boolean(entry) &&
        typeof (entry as PinnedFilter).id === "string" &&
        typeof (entry as PinnedFilter).name === "string" &&
        typeof (entry as PinnedFilter).href === "string"
    );
    return pins.slice(0, MAX_PINS);
  } catch {
    return null;
  }
}

function writePins(key: string, pins: PinnedFilter[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(pins));
  } catch {
    /* ذخیره‌سازی در دسترس نیست؛ پین‌ها فقط همین نشست می‌مانند */
  }
}

export default function PinnedFiltersHost({
  list,
  userKey,
  currentHref,
  defaults
}: {
  list: string;
  userKey: string;
  currentHref: string;
  defaults: PinnedFilter[];
}) {
  const [pins, setPins] = useState<PinnedFilter[] | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [request, setRequest] = useState<PinRequest | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const key = storageKey(list, userKey);
    const stored = readPins(key);
    if (stored) {
      setPins(stored);
    } else {
      setPins(defaults.slice(0, MAX_PINS));
      writePins(key, defaults.slice(0, MAX_PINS));
    }
    // پیش‌فرض‌ها ثابت هر صفحه‌اند و فقط برای نخستین بذر خوانده می‌شوند
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, userKey]);

  useEffect(() => {
    function onRequest(event: Event) {
      setRequest((event as CustomEvent<PinRequest>).detail);
      setNaming(true);
      setName("");
    }
    window.addEventListener(REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(REQUEST_EVENT, onRequest);
  }, []);

  useEffect(() => {
    if (naming) inputRef.current?.focus();
  }, [naming]);

  function persist(next: PinnedFilter[]) {
    setPins(next);
    writePins(storageKey(list, userKey), next);
  }

  function savePin() {
    const target = request?.currentHref ?? currentHref;
    const trimmed = name.trim();
    if (!trimmed) {
      showAdminToast("err", "نام کوتاهی برای پین بنویسید.");
      return;
    }
    if (trimmed.length > 40) {
      showAdminToast("err", "نام پین حداکثر ۴۰ نویسه است.");
      return;
    }
    if (pins && pins.some((pin) => filterSignature(pin.href) === filterSignature(target))) {
      showAdminToast("err", "این ترکیب فیلتر قبلاً پین شده است.");
      return;
    }
    if (pins && pins.length >= MAX_PINS) {
      showAdminToast("err", "بیشتر از ۸ پین نمی‌شود؛ اول یکی را حذف کنید.");
      return;
    }
    persist([...(pins ?? []), { id: `pin-${Date.now()}`, name: trimmed, href: stripPage(target) }]);
    showAdminToast("ok", `پین «${trimmed}» ذخیره شد؛ از همین حالا بالای فیلترها یک‌کلیکه است.`);
    setNaming(false);
    setRequest(null);
  }

  function removePin(id: string) {
    if (!pins) return;
    persist(pins.filter((pin) => pin.id !== id));
    showAdminToast("ok", "پین حذف شد.");
  }

  const currentSignature = filterSignature(request?.currentHref ?? currentHref);

  return (
    <div className="space-y-2">
      {pins && pins.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="فیلترهای پین‌شده">
          <span className="text-[11px] font-bold text-tart-muted">پین‌شده‌ها</span>
          {pins.map((pin) => {
            const active = filterSignature(pin.href) === currentSignature;
            return (
              <span
                key={pin.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? "border-tart-red/30 bg-tart-red/10 text-tart-red-dark"
                    : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
                }`}
              >
                <Link href={pin.href} aria-current={active ? "true" : undefined}>
                  {pin.name}
                </Link>
                <button
                  type="button"
                  onClick={() => removePin(pin.id)}
                  aria-label={`حذف پین ${pin.name}`}
                  className="grid h-5 w-5 place-items-center rounded-full bg-white/80 text-xs leading-none text-tart-red-dark transition hover:bg-tart-red hover:text-white"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      )}

      {naming && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-tart-charcoal/10 bg-white p-2">
          <span className="text-[11px] font-bold text-tart-muted">نام این پین</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="مثلاً در انتظار تأیید امروز"
            aria-label="نام کوتاه فارسی برای این ترکیب فیلتر"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                savePin();
              }
              if (event.key === "Escape") {
                setNaming(false);
                setRequest(null);
              }
            }}
            className="w-56 rounded-lg border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={savePin}
            className="rounded-full bg-tart-red px-4 py-2 text-[11px] font-bold text-white transition hover:bg-tart-red-dark"
          >
            ذخیرهٔ پین
          </button>
          <button
            type="button"
            onClick={() => {
              setNaming(false);
              setRequest(null);
            }}
            className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40"
          >
            انصراف
          </button>
        </div>
      )}
    </div>
  );
}
