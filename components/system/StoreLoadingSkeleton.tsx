type StoreLoadingSkeletonProps = {
  variant?: "store" | "account";
};

/** اسکلتون مشترک صفحه‌های فروشگاه؛ وقتی صفحهٔ بعدی از سرور می‌رسد بی‌درنگ جای خود را باز می‌کند */
export default function StoreLoadingSkeleton({ variant = "store" }: StoreLoadingSkeletonProps) {
  if (variant === "account") {
    return (
      <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true" aria-label="در حال بارگذاری صفحهٔ حساب">
        <div className="animate-pulse motion-reduce:animate-none">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="h-3 w-24 rounded-full bg-tart-surface-sunken" />
              <div className="mt-2 h-8 w-48 rounded-full bg-tart-surface-sunken" />
              <div className="mt-2 h-3 w-32 rounded-full bg-tart-surface-sunken/80" />
            </div>
            <div className="flex gap-2">
              <div className="h-11 w-11 rounded-full bg-tart-surface-sunken" />
              <div className="h-11 w-24 rounded-full bg-tart-surface-sunken" />
            </div>
          </div>
          <div className="mt-7 flex gap-2 overflow-hidden">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="h-10 w-24 flex-none rounded-full bg-tart-surface-sunken/80" />
            ))}
          </div>
          <div className="mt-7 grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-3xl border border-tart-charcoal/5 bg-white/75 p-5">
                <div className="h-4 w-28 rounded-full bg-tart-surface-sunken" />
                <div className="mt-3 h-3 w-3/4 rounded-full bg-tart-surface-sunken/80" />
                <div className="mt-2 h-3 w-1/2 rounded-full bg-tart-surface-sunken/70" />
                <div className="mt-5 h-10 w-32 rounded-full bg-tart-surface-sunken/80" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-5" aria-busy="true" aria-label="در حال بارگذاری صفحه">
      <div className="animate-pulse motion-reduce:animate-none">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="h-3 w-24 rounded-full bg-tart-surface-sunken" />
            <div className="mt-2 h-7 w-44 rounded-full bg-tart-surface-sunken" />
          </div>
          <div className="h-10 w-10 flex-none rounded-full bg-tart-surface-sunken" />
        </div>
        <div className="mt-6 h-28 rounded-[24px] bg-tart-surface-sunken/80" />
        <div className="mt-5 flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-10 w-20 flex-none rounded-full bg-tart-surface-sunken/80" />
          ))}
        </div>
        <div className="mt-5 space-y-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 rounded-[20px] border border-tart-charcoal/5 bg-white/70 p-3">
              <div className="h-20 w-20 flex-none rounded-2xl bg-tart-surface-sunken" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded-full bg-tart-surface-sunken" />
                <div className="h-3 w-1/2 rounded-full bg-tart-surface-sunken/80" />
                <div className="h-4 w-24 rounded-full bg-tart-surface-sunken/80" />
              </div>
              <div className="h-10 w-10 flex-none rounded-full bg-tart-surface-sunken/80" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
