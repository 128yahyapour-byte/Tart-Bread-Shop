import Link from "next/link";
import type { ReactNode } from "react";

/**
 * حالت خالی مشترک پنل مدیریت: یک جملهٔ فارسی روشن دربارهٔ چرایی خالی‌بودن،
 * یک اقدام اصلی روشن و در حالت فیلترشده فقط پیام «با این فیلترها چیزی نیست»
 * با دکمهٔ پاک‌کردن فیلترها (بدون دکمهٔ اقدامِ بی‌ربط). رنگ‌بندی کرم و سرخ
 * تارت، آیکن کوچک و تمام‌عرض در موبایل.
 */
export default function AdminEmptyState({
  title,
  description,
  action,
  filtered = false,
  clearHref,
  onClear,
  clearLabel = "پاک‌کردن فیلترها",
  icon
}: {
  /** جملهٔ روشن چرا این بخش خالی است؛ در حالت فیلترشده نادیده گرفته می‌شود */
  title?: string;
  description?: string;
  /** اقدام اصلی وقتی هیچ فیلتری فعال نیست */
  action?: { label: string; href?: string; onClick?: () => void };
  /** فیلتر یا جست‌وجو فعال است و نتیجه‌ای ندارد */
  filtered?: boolean;
  /** نشانی بازگشت به فهرست بدون فیلتر */
  clearHref?: string;
  /** پاک‌کردن فیلترهای سمت کلاینت (وقتی فیلترها در نشانی صفحه نیستند) */
  onClear?: () => void;
  clearLabel?: string;
  icon?: ReactNode;
}) {
  const finalTitle = filtered ? "با این فیلترها چیزی نیست" : title ?? "هنوز موردی ثبت نشده است.";

  return (
    <div className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-tart-red/25 bg-gradient-to-b from-tart-cream/80 to-white px-4 py-7 text-center sm:py-9">
      <span
        aria-hidden="true"
        className="grid h-11 w-11 place-items-center rounded-full bg-tart-red/8 text-tart-red"
      >
        {icon ?? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Z" />
            <path d="M4 8.5 12 13l8-4.5M12 13v7" />
          </svg>
        )}
      </span>

      <p className="text-sm font-extrabold leading-6 text-tart-charcoal">{finalTitle}</p>
      {!filtered && description ? (
        <p className="max-w-md text-xs leading-6 text-tart-muted">{description}</p>
      ) : null}

      {filtered ? (
        onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-tart-charcoal/12 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark sm:w-auto"
          >
            {clearLabel}
          </button>
        ) : clearHref ? (
          <Link
            href={clearHref}
            className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-tart-charcoal/12 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark sm:w-auto"
          >
            {clearLabel}
          </Link>
        ) : null
      ) : action ? (
        action.href ? (
          <Link
            href={action.href}
            className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.22)] transition hover:bg-tart-red-dark sm:w-auto"
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.22)] transition hover:bg-tart-red-dark sm:w-auto"
          >
            {action.label}
          </button>
        )
      ) : null}
    </div>
  );
}
