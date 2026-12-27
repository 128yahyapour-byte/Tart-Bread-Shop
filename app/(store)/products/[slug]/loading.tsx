export default function ProductDetailLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-5" aria-busy="true" aria-label="در حال بارگذاری صفحهٔ نان">
      <div className="animate-pulse motion-reduce:animate-none">
        <div className="h-4 w-40 rounded-full bg-tart-surface-sunken" />
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="aspect-square rounded-[28px] bg-tart-surface-sunken/85" />
          <div className="flex flex-col justify-center space-y-3">
            <div className="h-4 w-20 rounded-full bg-tart-surface-sunken/80" />
            <div className="h-8 w-2/3 rounded-full bg-tart-surface-sunken" />
            <div className="h-4 w-full rounded-full bg-tart-surface-sunken/75" />
            <div className="h-4 w-4/5 rounded-full bg-tart-surface-sunken/70" />
            <div className="mt-2 h-7 w-32 rounded-full bg-tart-surface-sunken" />
            <div className="mt-3 h-12 w-full rounded-full bg-tart-surface-sunken/85" />
          </div>
        </div>
      </div>
    </div>
  );
}
