"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * هدر چسبان پوستهٔ موبایل: بلور ملایم روی پس‌زمینهٔ نیمه‌شفاف معنایی و
 * shrinking هنگام اسکرول (۶۴ → ۵۶ پیکسل). همهٔ رنگ‌ها از متغیرهای معنایی
 * tokens.css می‌آیند. کاربران prefers-reduced-motion بدون گذار می‌بینند.
 */
export default function AppHeader({
  leading,
  title,
  actions,
  className = ""
}: {
  /** آیتم اول (سمت راست در RTL): لوگو یا دکمهٔ منو */
  leading?: ReactNode;
  /** عنوان هدر؛ در حالت جمع‌شده کوچک می‌شود */
  title?: ReactNode;
  /** اقلام سمت چپ: جست‌وجو، سبد و… */
  actions?: ReactNode;
  className?: string;
}) {
  const [compact, setCompact] = useState(false);
  const ticking = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        setCompact(window.scrollY > 24);
        ticking.current = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b transition-[height,background-color,box-shadow] motion-reduce:transition-none ${className}`}
      style={{
        backgroundColor: "var(--m3-header-bg)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        borderColor: "var(--m3-outline-variant)",
        boxShadow: compact ? "var(--m3-elev-2)" : "none"
      }}
      data-compact={compact ? "true" : "false"}
    >
      <div
        className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-4 transition-[height] duration-200 motion-reduce:transition-none"
        style={{
          height: compact ? "var(--m3-header-height-compact)" : "var(--m3-header-height)",
          transitionTimingFunction: "var(--m3-ease-standard)"
        }}
      >
        {leading ? <div className="flex shrink-0 items-center">{leading}</div> : null}
        {title ? (
          <div
            className="min-w-0 flex-1 truncate font-display font-bold text-on-surface transition-colors duration-200 motion-reduce:transition-none"
            style={{
              fontSize: compact ? "var(--m3-type-title-medium)" : "var(--m3-type-title-large)",
              transitionTimingFunction: "var(--m3-ease-standard)"
            }}
          >
            {title}
          </div>
        ) : (
          <div className="flex-1" />
        )}
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
    </header>
  );
}
