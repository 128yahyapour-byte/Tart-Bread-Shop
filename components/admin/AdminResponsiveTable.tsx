import type { ReactNode } from "react";

/**
 * جدول مشترک پنل: روی دسکتاپ همان جدول قبلی است و زیر ۷۶۸ پیکسل هر ردیف را
 * با CSS و data-label هر سلول به کارت تمام‌عرض تبدیل می‌کند؛ داده‌ای کپی نمی‌شود.
 */
export default function AdminResponsiveTable({
  children,
  wrapperClassName = "",
  tableClassName = "",
  anchorId
}: {
  children: ReactNode;
  wrapperClassName?: string;
  tableClassName?: string;
  /** شناسهٔ سربرگ جدول برای اسکرول نرم صفحه‌بندی بدون ریلود */
  anchorId?: string;
}) {
  return (
    <div id={anchorId} className={`admin-responsive-table-wrap scroll-mt-24 ${wrapperClassName}`.trim()}>
      <table className={`admin-responsive-table ${tableClassName}`.trim()}>{children}</table>
    </div>
  );
}
