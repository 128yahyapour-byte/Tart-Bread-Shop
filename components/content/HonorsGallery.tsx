"use client";

import { useEffect, useState } from "react";

export interface GalleryItem {
  src: string;
  srcSet: string;
  sizes: string;
  alt: string;
  caption: string;
  detail: string;
  width: number;
  height: number;
  kind: "ceremony" | "award";
}

export default function HonorsGallery({ items }: { items: GalleryItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const open = openIndex === null ? null : items[openIndex];

  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenIndex(null);
      if (event.key === "ArrowLeft") setOpenIndex((current) => (current === null ? current : (current + 1) % items.length));
      if (event.key === "ArrowRight") setOpenIndex((current) => (current === null ? current : (current - 1 + items.length) % items.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, items.length]);

  return (
    <>
      <div className="grid gap-5 md:grid-cols-[1.5fr_1fr]">
        {items.map((item, index) => (
          <button
            key={item.src}
            type="button"
            onClick={() => setOpenIndex(index)}
            aria-label={`بزرگ‌نمایی ${item.caption}`}
            className="group relative overflow-hidden rounded-3xl bg-tart-wheat text-right shadow-[0_4px_24px_rgba(26,26,26,.06)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.src}
              srcSet={item.srcSet}
              sizes={item.sizes}
              alt={item.alt}
              width={item.width}
              height={item.height}
              loading="lazy"
              className="max-h-[420px] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute inset-x-0 bottom-0 block bg-gradient-to-t from-tart-charcoal/85 to-transparent p-4 text-white">
              <strong className="block text-sm font-extrabold">{item.caption}</strong>
              <small className="mt-0.5 block text-[11px] text-[#eadfce]">{item.detail}</small>
            </span>
          </button>
        ))}
      </div>

      {open && openIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="گالری تصاویر افتخارات"
          className="fixed inset-0 z-50 grid place-items-center bg-tart-charcoal/85 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpenIndex(null);
          }}
        >
          <div className="w-full max-w-5xl">
            <div className="mb-3 flex items-center justify-between text-sm font-bold text-white">
              <span className="font-nums">{openIndex + 1} از {items.length}</span>
              <button
                type="button"
                onClick={() => setOpenIndex(null)}
                aria-label="بستن گالری"
                className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-xl text-white transition hover:bg-white/20"
              >
                ×
              </button>
            </div>
            <figure className="overflow-hidden rounded-3xl bg-tart-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={open.src} srcSet={open.srcSet} sizes="96vw" alt={open.alt} className="max-h-[72vh] w-full object-contain" />
              <figcaption className="bg-white px-5 py-4 text-sm font-bold text-tart-charcoal">
                {open.caption}
                <span className="block text-xs font-normal text-tart-muted">{open.detail} · آرشیو مجتمع</span>
              </figcaption>
            </figure>
            {items.length > 1 && (
              <div className="mt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setOpenIndex((openIndex - 1 + items.length) % items.length)}
                  aria-label="قاب پیشین"
                  className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  قاب پیشین
                </button>
                <button
                  type="button"
                  onClick={() => setOpenIndex((openIndex + 1) % items.length)}
                  aria-label="قاب بعدی"
                  className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  قاب بعدی
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
