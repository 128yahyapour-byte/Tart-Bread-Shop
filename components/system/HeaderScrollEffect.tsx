"use client";

import { useEffect } from "react";

/**
 * سایهٔ ملایم سربرگ هنگام اسکرول؛ بدون تغییر ارتفاع تا چیدمان و
 * نوارهای چسبان زیر هدر جابه‌جا نشوند.
 */
export default function HeaderScrollEffect() {
  useEffect(() => {
    const header = document.getElementById("store-header");
    if (!header) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      header.dataset.scrolled = window.scrollY > 10 ? "true" : "false";
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
