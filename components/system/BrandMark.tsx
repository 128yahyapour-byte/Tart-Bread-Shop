import Link from "next/link";

/**
 * نشان برند متنی — جایگزین تصویر وردمارک که بریده رندر می‌شد.
 * دو سطر: «نان تارت» با قلم فارسی ضخیم و «TART BREAD» با قلم لاتین حروف‌فاصله‌دار.
 */
export default function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex min-h-12 min-w-12 flex-col items-start justify-center gap-0.5" aria-label="مجتمع نان تارت، صفحه اصلی">
      <strong className="text-xl font-black leading-6 text-tart-red">نان تارت</strong>
      <span className="font-latin text-[9px] font-bold leading-3 tracking-[0.22em] text-tart-charcoal/70">TART BREAD</span>
    </Link>
  );
}
