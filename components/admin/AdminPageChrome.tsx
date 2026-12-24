import type { ReactNode } from "react";

/**
 * سربرگ مشترک صفحه‌های پنل: عنوان، توضیح یک‌خطی و اکشن‌های صفحه در یک ردیف
 * در دسکتاپ و دو ردیف مرتب در موبایل (عنوان بالا، اکشن‌ها پایین).
 */
export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-bold text-tart-red-dark">{eyebrow}</p> : null}
        <h1 className={`text-xl font-extrabold sm:text-2xl ${eyebrow ? "mt-1" : ""}`.trim()}>{title}</h1>
        {description ? (
          <div className="mt-1 max-w-3xl text-sm leading-6 text-tart-muted">{description}</div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      ) : null}
    </header>
  );
}

/**
 * نوار فیلتر/جست‌وجوی مشترک پنل: درست زیر سربرگ می‌آید و هنگام اسکرول
 * چسبان می‌ماند تا کاربر فیلترها را گم نکند. دکمهٔ «پاک‌کردن فیلترها» از
 * طریق prop «clear» فقط وقتی فیلتری فعال است نمایش داده می‌شود.
 */
export function AdminFilterBar({
  children,
  clear,
  label = "نوار فیلتر و جست‌وجو"
}: {
  children: ReactNode;
  clear?: ReactNode;
  label?: string;
}) {
  return (
    <div className="sticky top-16 z-20 -mx-4 border-y border-tart-charcoal/8 bg-tart-cream/95 px-4 py-2.5 shadow-[0_8px_20px_rgba(26,26,26,.06)] backdrop-blur sm:-mx-5 sm:px-5 lg:-mx-7 lg:px-7">
      <div
        role="search"
        aria-label={label}
        className="rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-full sm:basis-auto">{children}</div>
          {clear ? (
            <div className="flex w-full shrink-0 justify-end sm:w-auto">{clear}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** شمار نتایج در پایین فهرست، هم‌شکل با شمار صفحه‌بندی پنل */
export function AdminResultsCount({ children }: { children: ReactNode }) {
  return (
    <p className="text-center text-xs font-bold text-tart-muted" aria-live="polite">
      {children}
    </p>
  );
}
