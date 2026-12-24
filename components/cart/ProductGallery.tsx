"use client";

import { useState, type CSSProperties } from "react";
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

  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        style={transitionStyle}
        src={current.url}
        srcSet={breadSrcSet(current.url)}
        sizes="(min-width: 768px) 50vw, 100vw"
        alt={current.alt_text ?? name}
        className="aspect-square w-full rounded-panel border border-tart-line bg-tart-surface object-contain p-4 shadow-soft"
        decoding="async"
      />
      {ordered.length > 1 && (
        <div className="flex justify-center gap-2">
          {ordered.map((image, dot) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(dot)}
              aria-label={`تصویر ${dot + 1}`}
              className="grid h-11 w-8 place-items-center rounded-lg"
              aria-pressed={dot === index}
            >
              <span
                aria-hidden="true"
                className={`block h-2.5 w-2.5 rounded-full transition-colors ${
                  dot === index ? "bg-tart-accent" : "bg-tart-charcoal/20"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
