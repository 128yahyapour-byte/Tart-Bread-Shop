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
      <div style={transitionStyle} className="grid aspect-square place-items-center rounded-3xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
        <span className="font-latin text-sm font-bold text-tart-brown/70">TART BREAD</span>
      </div>
    );
  }

  const current = ordered[Math.min(index, ordered.length - 1)];

  return (
    <div className="space-y-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img style={transitionStyle} src={current.url} srcSet={breadSrcSet(current.url)} sizes="(min-width: 768px) 50vw, 100vw" alt={current.alt_text ?? name} className="aspect-square w-full rounded-3xl bg-white object-contain p-3 shadow-[0_22px_60px_rgba(139,90,43,.14)]" decoding="async" />
      {ordered.length > 1 && (
        <div className="flex justify-center gap-2">
          {ordered.map((image, dot) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(dot)}
              aria-label={`تصویر ${dot + 1}`}
              className={`h-2.5 rounded-full transition-all ${dot === index ? "w-8 bg-tart-red" : "w-2.5 bg-tart-charcoal/15"}`}
              aria-pressed={dot === index}
            />
          ))}
        </div>
      )}
    </div>
  );
}
