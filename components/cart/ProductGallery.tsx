"use client";

import { useRef, useState, type CSSProperties, type TouchEvent } from "react";
import { breadSrcSet } from "@/lib/images";

export default function ProductGallery({
  images,
  name,
  viewTransitionId
}: {
  images: { id: string; url: string; alt_text: string | null; is_cover: boolean }[];
  name: string;
  viewTransitionId?: string;
}) {
  const ordered = [...images].sort((a, b) => (b.is_cover ? 1 : 0) - (a.is_cover ? 1 : 0));
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const transitionStyle = viewTransitionId
    ? ({ viewTransitionName: viewTransitionId } as CSSProperties)
    : undefined;

  if (ordered.length === 0) {
    return (
      <div style={transitionStyle} className="grid aspect-square place-items-center rounded-panel bg-tart-surface-sunken">
        <span className="font-latin text-sm font-medium text-tart-brown">TART BREAD</span>
      </div>
    );
  }

  const current = ordered[Math.min(index, ordered.length - 1)];

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartX.current;
    touchStartX.current = null;
    if (start === null || ordered.length < 2) return;
    const delta = (event.changedTouches[0]?.clientX ?? start) - start;
    if (Math.abs(delta) < 40) return;
    setIndex((currentIndex) => {
      const step = delta < 0 ? 1 : -1;
      return (currentIndex + step + ordered.length) % ordered.length;
    });
  }

  return (
    <div className="space-y-3">
      <div
        data-product-gallery
        className="relative overflow-hidden rounded-panel border border-tart-line bg-tart-surface shadow-soft"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.url}
          style={transitionStyle}
          src={current.url}
          srcSet={breadSrcSet(current.url)}
          sizes="(min-width: 768px) 50vw, 100vw"
          alt={current.alt_text ?? name}
          className="tart-fade-in aspect-square w-full object-contain p-4"
          decoding="async"
        />
        {ordered.length > 1 && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-tart-charcoal/70 px-2.5 py-1 font-nums text-[11px] font-bold text-white backdrop-blur">
            {(index + 1).toLocaleString("fa-IR")} از {ordered.length.toLocaleString("fa-IR")}
          </span>
        )}
      </div>
      {ordered.length > 1 && (
        <div className="flex justify-center gap-2">
          {ordered.map((image, dot) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(dot)}
              aria-label={`تصویر ${dot + 1}`}
              className="grid h-11 w-9 place-items-center rounded-lg"
              aria-pressed={dot === index}
            >
              <span
                aria-hidden="true"
                className={`block rounded-full transition-all duration-200 ${
                  dot === index ? "h-2.5 w-5 bg-tart-accent" : "h-2.5 w-2.5 bg-tart-charcoal/20"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
