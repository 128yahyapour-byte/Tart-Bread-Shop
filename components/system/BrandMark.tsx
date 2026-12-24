import Link from "next/link";

/**
 * نشان برند متنی — جایگزین تصویر وردمارک که بریده رندر می‌شد.
 * دو سطر: «نان تارت» با قلم فارسی و «TART BREAD» با قلم لاتین.
 */
export default function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex min-h-12 min-w-12 flex-col items-start justify-center gap-0.5" aria-label="مجتمع نان تارت، صفحه اصلی">
      <strong className="text-xl font-semibold leading-6 text-tart-accent">نان تارت</strong>
      <span className="font-latin text-xs font-medium leading-4 text-tart-ink-soft">TART BREAD</span>
    </Link>
  );
}
