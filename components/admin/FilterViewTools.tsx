"use client";

import Link from "next/link";
import { showAdminToast } from "@/components/admin/AdminToast";
import PinnedFiltersHost, { openPinNaming, type PinnedFilter } from "@/components/admin/PinnedFilters";

/**
 * ابزارهای دید فهرست‌های پنل: میان‌برهای دیدِ آماده زیر فیلترها (همان فیلترهای
 * پرکاربرد با یک لمس)، دکمهٔ «کپی لینک این فیلتر» که نشانی فعلی صفحه را با
 * همهٔ فیلترها در کلیپ‌بورد کپی می‌کند، دکمهٔ پین که همین ترکیب فیلتر را با نام
 * کوتاه فارسی در localStorage همان مرورگر ذخیره می‌کند و چیپ فیلترهای فعال
 * بالای جدول. هیچ API تازه‌ای لازم نیست.
 */

export type FilterViewShortcut = {
  label: string;
  href: string;
  active: boolean;
};

export type ActiveFilterChip = {
  key: string;
  label: string;
  value: string;
  removeHref: string;
};

export type FilterPins = {
  list: string;
  userKey: string;
  currentHref: string;
  defaults: PinnedFilter[];
};

export default function FilterViewTools({
  shortcuts,
  activeFilters,
  pins
}: {
  shortcuts: FilterViewShortcut[];
  activeFilters: ActiveFilterChip[];
  pins?: FilterPins;
}) {
  async function copyFilterLink() {
    /* نشانی فعلی صفحه با همهٔ فیلترها در کلیپ‌بورد کپی می‌شود */
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showAdminToast("ok", "نشانی این فیلتر کپی شد؛ می‌توانید برای همکارتان بفرستید.");
    } catch {
      showAdminToast("err", "کپی خودکار در دسترس نیست؛ نشانی صفحه را از نوار مرورگر بردارید.");
    }
  }

  return (
    <div className="space-y-3">
      {pins && (
        <PinnedFiltersHost
          list={pins.list}
          userKey={pins.userKey}
          currentHref={pins.currentHref}
          defaults={pins.defaults}
        />
      )}

      <div className="flex flex-wrap items-center gap-2" aria-label="دیدهای آماده">
        <span className="text-[11px] font-bold text-tart-muted">دیدهای آماده</span>
        {shortcuts.map((shortcut) => (
          <Link
            key={shortcut.label}
            href={shortcut.href}
            aria-current={shortcut.active ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-[11px] font-bold transition ${
              shortcut.active
                ? "border-tart-red/30 bg-tart-red/10 text-tart-red-dark"
                : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
            }`}
          >
            {shortcut.label}
          </Link>
        ))}
        {pins && (
          <button
            type="button"
            onClick={() => openPinNaming({ list: pins.list, userKey: pins.userKey, currentHref: pins.currentHref })}
            className="inline-flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-1.5 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
              <path d="M9 3h6l-1 6.5 3 2.5v2H7v-2l3-2.5L9 3Z" />
              <path d="M12 14v7" />
            </svg>
            پین این فیلتر
          </button>
        )}
        <button
          type="button"
          onClick={copyFilterLink}
          className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-tart-charcoal/10 bg-white px-3.5 py-1.5 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" />
            <path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1" />
          </svg>
          کپی لینک این فیلتر
        </button>
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="فیلترهای فعال">
          {activeFilters.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-tart-red/20 bg-tart-red/8 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark"
            >
              <span>
                {chip.label}: {chip.value}
              </span>
              <Link
                href={chip.removeHref}
                aria-label={`حذف فیلتر ${chip.label}`}
                className="grid h-5 w-5 place-items-center rounded-full bg-white/80 text-xs leading-none text-tart-red-dark transition hover:bg-white"
              >
                ×
              </Link>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
