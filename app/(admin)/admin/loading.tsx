/** اسکلتون بارگذاری مشترک پنل مدیریت — صفحه‌های سنگین سفید نمی‌مانند */
export default function AdminLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="h-8 w-48 animate-pulse rounded-xl bg-tart-charcoal/8" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-24 animate-pulse rounded-2xl bg-tart-charcoal/6" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-tart-charcoal/5" />
      <p className="sr-only">در حال بارگذاری؛ کمی صبر کنید.</p>
    </div>
  );
}
