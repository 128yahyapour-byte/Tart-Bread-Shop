"use client";

import Link from "next/link";
import HairlineFigure from "@/components/system/HairlineFigure";

export default function ErrorPage({ reset }: { reset?: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-tart-cream px-5 py-12 text-center text-tart-charcoal">
      <div className="w-full max-w-lg rounded-panel border border-tart-line bg-tart-surface p-8 shadow-soft">
        <HairlineFigure figure="terrain" label="برج‌های ایزومتریک روی سکو" intensity={0.6} />
        <p className="mt-4 font-latin text-5xl font-semibold text-tart-red">500</p>
        <h1 className="mt-4 text-2xl font-semibold text-pretty">مشکلی در تنور پیش آمد</h1>
        <p className="mt-3 text-sm leading-8 text-tart-muted">این صفحه موقتاً در دسترس نیست. دوباره تلاش کنید یا به صفحهٔ اصلی برگردید.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {reset && <button type="button" onClick={reset} className="min-h-12 rounded-control bg-tart-accent px-6 text-sm font-semibold text-white transition-colors hover:bg-tart-accent-strong">تلاش دوباره</button>}
          <Link href="/" className="inline-flex min-h-12 items-center rounded-control border border-tart-line-strong bg-tart-surface px-6 text-sm font-semibold transition-colors hover:border-tart-accent/40">صفحهٔ اصلی</Link>
        </div>
      </div>
    </main>
  );
}
