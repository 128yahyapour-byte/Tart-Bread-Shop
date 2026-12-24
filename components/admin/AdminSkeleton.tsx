import type { CSSProperties, ReactNode } from "react";
import styles from "./AdminSkeleton.module.css";

/** بلوک خاکستری کم‌رنگ با موج ملایم؛ همهٔ اسکلتون‌های پنل از همین ساخته می‌شوند. */
function Block({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={`${styles.block} ${className}`.trim()} style={style} />;
}

function Status({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label="در حال بارگذاری" className={className}>
      <span className="sr-only">در حال بارگذاری؛ کمی صبر کنید.</span>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
}

export function AdminHeaderSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-2">
        <Block className="h-3 w-24 rounded-full" />
        <Block className="h-8 w-52 max-w-full rounded-xl" />
        <Block className="h-4 w-80 max-w-full rounded-lg" />
      </div>
      {actions ? (
        <div className="flex flex-wrap gap-2">
          <Block className="h-10 w-28 rounded-full" />
          <Block className="h-10 w-24 rounded-full" />
        </div>
      ) : null}
    </div>
  );
}

function KpiGrid({ count, columns }: { count: number; columns: string }) {
  return (
    <div className={`grid gap-4 ${columns}`}>
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          <Block className="h-3 w-24 rounded-full" />
          <Block className="mt-2.5 h-7 w-32 max-w-full rounded-lg" />
          <Block className="mt-2 h-3 w-28 max-w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function AdminKpiCardsSkeleton({
  count = 6,
  columns = "sm:grid-cols-2 xl:grid-cols-3"
}: {
  count?: number;
  columns?: string;
}) {
  return (
    <Status>
      <KpiGrid count={count} columns={columns} />
    </Status>
  );
}

function ChartCard() {
  return (
    <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Block className="h-4 w-36 rounded-lg" />
          <Block className="h-3 w-48 rounded-full" />
        </div>
        <Block className="h-3 w-3 rounded-full" />
      </div>
      <div className="mt-4 flex h-56 items-end gap-2 rounded-xl bg-tart-cream/45 p-3">
        {Array.from({ length: 14 }, (_, index) => (
          <Block
            key={index}
            className="flex-1 rounded-t-lg"
            // ارتفاع میله‌ها ثابت و ملایم است تا چیدمان واقعی نمودار حس شود
            style={{ height: `${32 + ((index * 17) % 58)}%` }}
          />
        ))}
      </div>
    </section>
  );
}

export function AdminChartSkeleton() {
  return (
    <Status>
      <ChartCard />
    </Status>
  );
}

function TableCard({ rows, columns = 4 }: { rows: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="hidden border-b border-tart-charcoal/8 bg-tart-cream/60 p-3 md:grid md:grid-cols-[1.5fr_1fr_1fr_auto] md:gap-3">
        {Array.from({ length: columns }, (_, index) => (
          <Block key={index} className="h-3 w-full max-w-[90px] rounded-full" />
        ))}
      </div>
      <div className="divide-y divide-tart-charcoal/5">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-2.5 p-3 md:grid md:grid-cols-[1.5fr_1fr_1fr_auto] md:items-center md:gap-3"
          >
            <div className="flex items-center gap-3">
              <Block className="h-9 w-9 flex-none rounded-xl" />
              <Block className="h-4 w-2/3 max-w-[180px] rounded-lg" />
            </div>
            <Block className="h-3 w-24 rounded-full" />
            <Block className="h-3 w-20 rounded-full" />
            <Block className="h-8 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function FilterCard() {
  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="flex flex-wrap items-center gap-2">
        <Block className="h-10 min-w-48 flex-1 rounded-xl" />
        <Block className="h-10 w-28 rounded-xl" />
        <Block className="h-10 w-24 rounded-full" />
      </div>
    </div>
  );
}

function QuickActionsBar() {
  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="flex items-center gap-2 overflow-hidden">
        <Block className="hidden h-3 w-16 shrink-0 rounded-full sm:block" />
        {Array.from({ length: 4 }, (_, index) => (
          <Block key={index} className="h-12 w-36 shrink-0 rounded-full" />
        ))}
      </div>
    </div>
  );
}

function PanelCard({ rows = 4 }: { rows?: number }) {
  return (
    <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <div className="mb-4 space-y-2">
        <Block className="h-4 w-32 rounded-lg" />
        <Block className="h-3 w-48 rounded-full" />
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-3 rounded-xl bg-tart-cream/55 p-3">
            <Block className="h-3 w-1/2 max-w-[180px] rounded-full" />
            <Block className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** اسکلتون داشبورد: سربرگ، نوار اقدام سریع، KPIها، نمودار و پنل‌ها */
export function AdminDashboardSkeleton() {
  return (
    <Status className="space-y-6">
      <AdminHeaderSkeleton />
      <QuickActionsBar />
      <KpiGrid count={6} columns="sm:grid-cols-2 xl:grid-cols-3" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartCard />
        </div>
        <PanelCard rows={5} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <PanelCard />
        <PanelCard />
      </div>
      <TableCard rows={5} />
    </Status>
  );
}

/** اسکلتون صفحه‌های فهرست/جدول پنل */
export function AdminTableSkeleton({
  rows = 8,
  columns = 4,
  showHeader = true,
  showFilters = true
}: {
  rows?: number;
  columns?: number;
  showHeader?: boolean;
  showFilters?: boolean;
}) {
  return (
    <Status className="space-y-5">
      {showHeader ? <AdminHeaderSkeleton /> : null}
      {showFilters ? <FilterCard /> : null}
      <TableCard rows={rows} columns={columns} />
    </Status>
  );
}

/** اسکلتون صفحهٔ گزارش‌ها: KPI، نمودارها و جدول‌ها */
export function AdminReportsSkeleton({
  showHeader = true,
  showFilters = true
}: {
  showHeader?: boolean;
  showFilters?: boolean;
}) {
  return (
    <Status className="space-y-5">
      {showHeader ? <AdminHeaderSkeleton /> : null}
      {showFilters ? <FilterCard /> : null}
      <KpiGrid count={4} columns="sm:grid-cols-2 xl:grid-cols-4" />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard />
        <ChartCard />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <PanelCard rows={5} />
        <PanelCard rows={5} />
      </div>
    </Status>
  );
}

/** اسکلتون تختهٔ پخت: سه ستون با کارت‌های سفارش هم‌شکل چیدمان واقعی */
export function AdminBakeBoardSkeleton() {
  return (
    <Status className="space-y-5">
      <AdminHeaderSkeleton actions={false} />
      <Block className="h-3 w-44 rounded-full" />
      <div className="flex gap-4 overflow-hidden pb-2 md:grid md:grid-cols-3">
        {Array.from({ length: 3 }, (_, column) => (
          <section key={column} className="min-w-[280px] shrink-0 md:min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-tart-cream px-3 py-2">
              <div className="space-y-1.5">
                <Block className="h-4 w-20 rounded-lg" />
                <Block className="h-3 w-14 rounded-full" />
              </div>
              <Block className="h-7 w-20 rounded-full" />
            </div>
            <div className="space-y-3">
              {Array.from({ length: column === 1 ? 3 : 2 }, (_, card) => (
                <article
                  key={card}
                  className="rounded-xl border border-tart-charcoal/6 bg-white p-3 shadow-[0_4px_16px_rgba(26,26,26,.04)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Block className="h-4 w-24 rounded-lg" />
                    <Block className="h-5 w-16 rounded-full" />
                  </div>
                  <Block className="mt-3 h-3 w-28 rounded-full" />
                  <Block className="mt-2 h-3 w-24 rounded-full" />
                  <div className="mt-3 space-y-2 border-t border-tart-charcoal/6 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Block className="h-3 w-1/2 rounded-full" />
                      <Block className="h-3 w-10 rounded-full" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Block className="h-3 w-2/5 rounded-full" />
                      <Block className="h-3 w-8 rounded-full" />
                    </div>
                  </div>
                  <Block className="mt-3 h-9 w-full rounded-full" />
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Status>
  );
}

/** اسکلتون تقویم تحویل اشتراک‌ها: خلاصه‌ها، ناوبری ماه و جدول ۷ ستونی */
export function AdminSubscriptionCalendarSkeleton() {
  return (
    <Status className="space-y-5">
      <AdminHeaderSkeleton />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <section
            key={index}
            className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
          >
            <Block className="h-3 w-28 rounded-full" />
            <Block className="mt-2 h-7 w-20 rounded-lg" />
            <Block className="mt-2 h-3 w-3/4 rounded-full" />
          </section>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <Block className="h-10 w-24 rounded-full" />
        <Block className="h-10 w-20 rounded-full" />
        <Block className="mr-auto h-10 w-32 rounded-full" />
      </div>
      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Block className="h-5 w-32 rounded-lg" />
          <Block className="h-6 w-48 rounded-full" />
        </div>
        <div className="overflow-hidden">
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }, (_, index) => (
              <Block key={index} className="mx-auto h-3 w-5 rounded-full" />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {Array.from({ length: 35 }, (_, index) => (
              <div
                key={index}
                className="min-h-[5.5rem] rounded-xl border border-tart-charcoal/6 bg-tart-cream/35 p-2"
              >
                <Block className="h-4 w-6 rounded-md" />
                {index % 5 === 1 && <Block className="mt-2 h-5 w-16 max-w-full rounded-full" />}
                {index % 5 === 3 && (
                  <>
                    <Block className="mt-2 h-4 w-14 max-w-full rounded-full" />
                    <Block className="mt-1 h-4 w-12 max-w-full rounded-full" />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </Status>
  );
}

/** اسکلتون فهرست درون‌کارتی برای بخش‌هایی که داده را سمت مرورگر می‌خوانند */
export function AdminInlineListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Status className="space-y-2">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tart-charcoal/6 bg-tart-cream/35 p-3"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Block className="h-4 w-2/3 max-w-[220px] rounded-lg" />
            <Block className="h-3 w-1/2 max-w-[160px] rounded-full" />
          </div>
          <Block className="h-6 w-20 rounded-full" />
          <Block className="h-8 w-16 rounded-full" />
        </div>
      ))}
    </Status>
  );
}
