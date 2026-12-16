"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset?: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-tart-cream px-5 py-12 text-center text-tart-charcoal">
      <div className="max-w-lg">
        <p className="font-latin text-6xl font-bold text-tart-red">500</p>
        <h1 className="mt-4 text-2xl font-extrabold text-pretty">مشکلی در تنور پیش آمد</h1>
        <p className="mt-3 text-sm leading-8 text-tart-muted">این صفحه موقتاً در دسترس نیست. دوباره تلاش کنید یا به صفحهٔ اصلی برگردید.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {reset && <button type="button" onClick={reset} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-tart-red-dark">تلاش دوباره</button>}
          <Link href="/" className="rounded-full border border-tart-charcoal/12 bg-white px-6 py-3 text-sm font-bold transition-colors hover:border-tart-red/40">صفحهٔ اصلی</Link>
        </div>
      </div>
    </main>
  );
}
