import Link from "next/link";

/**
 * نشان برند تارت: نقش خطی گندم و نان در کنار وردمارک دوسطری.
 */
export default function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} prefetch={true} className="group flex min-h-12 min-w-12 items-center gap-3" aria-label="مجتمع نان تارت، صفحه اصلی">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-[#171310] text-[#e3b36f] shadow-[0_8px_20px_rgba(23,19,16,.18)] transition-transform duration-300 group-hover:-rotate-6">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-6 w-6">
          <path d="M16 27V9" />
          <path d="M16 12c-3.4 0-5.6-1.9-6-5.2 3.3.1 5.5 1.9 6 5.2Z" />
          <path d="M16 12c3.4 0 5.6-1.9 6-5.2-3.3.1-5.5 1.9-6 5.2Z" />
          <path d="M16 18c-3.4 0-5.6-1.9-6-5.2 3.3.1 5.5 1.9 6 5.2Z" />
          <path d="M16 18c3.4 0 5.6-1.9 6-5.2-3.3.1-5.5 1.9-6 5.2Z" />
          <path d="M16 24c-3.4 0-5.6-1.9-6-5.2 3.3.1 5.5 1.9 6 5.2Z" />
          <path d="M16 24c3.4 0 5.6-1.9 6-5.2-3.3.1-5.5 1.9-6 5.2Z" />
        </svg>
      </span>
      <span className="flex flex-col items-start gap-0.5">
        <strong className="text-lg font-extrabold leading-6 text-tart-accent">نان تارت</strong>
        <span className="font-latin text-[10px] font-medium leading-4 tracking-[0.18em] text-tart-ink-soft">TART BREAD</span>
      </span>
    </Link>
  );
}
