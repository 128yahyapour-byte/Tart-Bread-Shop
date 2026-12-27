"use client";

import { showAdminToast } from "@/components/admin/AdminToast";

/**
 * شمارهٔ تماس مشتری در ردیف‌های پنل: لمس شماره تماس می‌گیرد و دکمهٔ کپی
 * شماره را در کلیپ‌بورد می‌گذارد و پیام فارسی نشان می‌دهد. هدف لمس حداقل ۴۸ پیکسل.
 */
export default function PhoneActions({
  phone,
  name,
  compact = false
}: {
  phone: string | null | undefined;
  name?: string | null;
  compact?: boolean;
}) {
  const value = String(phone ?? "").trim();
  if (!value) return <span className="text-[11px] text-tart-muted">بدون شماره</span>;
  const dialable = value.replace(/[^\d+]/g, "");

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("textarea");
        input.value = value;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      showAdminToast("ok", `شمارهٔ ${name ? `${name} ` : ""}کپی شد: ${value}`);
    } catch {
      showAdminToast("err", "کپی شماره انجام نشد؛ شماره را دستی بردارید.");
    }
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${compact ? "text-[11px]" : "text-xs"}`}>
      <a
        href={`tel:${dialable}`}
        dir="ltr"
        aria-label={`تماس با ${name ? `${name} ` : ""}${value}`}
        title="تماس"
        className="inline-flex min-h-12 items-center rounded-full border border-tart-charcoal/10 bg-white px-3 font-nums font-bold text-tart-red-dark transition hover:border-tart-red/40 hover:bg-tart-red/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40"
      >
        {value}
      </a>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={`کپی شمارهٔ ${value}`}
        title="کپی شماره"
        className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-full border border-tart-charcoal/10 bg-white px-3 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tart-red/40"
      >
        کپی
      </button>
    </span>
  );
}
