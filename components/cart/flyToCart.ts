/**
 * انیمیشن «پرواز تصویر محصول به سبد خرید».
 * تصویر محصول در یک لایهٔ شیشه‌ای کپی می‌شود و با یک قوس نرم به سبد خرید
 * (نوار شناور سبد، ناوبری پایین یا آیکن سبد در سربرگ) می‌رسد و در آن محو می‌شود.
 * همه‌چیز روی GPU (transform/opacity) اجرا می‌شود و با prefers-reduced-motion
 * فقط سبد خرید یک تکان کوتاه می‌خورد.
 */
const FLY_DURATION = 720;
const TARGET_ATTR = "data-cart-target";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isUsableTarget(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return false;
  const style = window.getComputedStyle(element);
  return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || "1") > 0;
}

/** سبد خرید مقصد: اول نوار شناور، بعد ناوبری پایین موبایل، در نهایت آیکن سربرگ */
export function findCartTarget(order: string[] = ["bar", "nav", "header"]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const targets = Array.from(document.querySelectorAll<HTMLElement>(`[${TARGET_ATTR}]`));
  for (const kind of order) {
    const match = targets.find((element) => element.getAttribute(TARGET_ATTR) === kind && isUsableTarget(element));
    if (match) return match;
  }
  return targets.find(isUsableTarget) ?? null;
}

function bumpTarget(target: HTMLElement, kind: "bump" | "shake" = "bump") {
  const className = kind === "shake" ? "tart-cart-shake" : "tart-cart-bump";
  target.classList.remove("tart-cart-bump", "tart-cart-shake");
  /* اجازه می‌دهیم انیمیشن قبلی پاک شود و دوباره از صفر اجرا شود */
  void target.offsetWidth;
  target.classList.add(className);
  window.setTimeout(() => target.classList.remove(className), 520);
}

/** وقتی یک عدد از سبد کم می‌شود، سبد یک تکون کوتاه می‌خورد */
export function shakeCartDown(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (prefersReducedMotion()) return;
  const target = findCartTarget(["nav", "bar", "header"]);
  if (target) bumpTarget(target, "shake");
}

function createFlyClone(source: HTMLElement | null, fallbackImage?: string | null) {
  const rect = source?.getBoundingClientRect();
  const width = Math.min(96, Math.max(56, rect?.width ?? 72));
  const height = Math.min(96, Math.max(56, rect?.height ?? 72));
  const clone = document.createElement("div");
  clone.className = "tart-fly-to-cart";
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.left = `${(rect?.left ?? window.innerWidth / 2 - width / 2) + ((rect?.width ?? width) - width) / 2}px`;
  clone.style.top = `${(rect?.top ?? window.innerHeight / 2 - height / 2) + ((rect?.height ?? height) - height) / 2}px`;

  const imageSrc = source instanceof HTMLImageElement ? source.currentSrc || source.src : fallbackImage;
  if (imageSrc) {
    const img = document.createElement("img");
    img.src = imageSrc;
    img.alt = "";
    img.decoding = "async";
    clone.appendChild(img);
  } else {
    clone.innerHTML =
      '<span class="tart-fly-bread" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 11c0-4 2.7-6 6-6s6 2 6 6c0 2-.8 3-1.5 3.5V19a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-4.5C6.8 14 6 13 6 11Z"/><path d="M9.5 10v2M12 9.5V12M14.5 10v2"/></svg></span>';
  }
  return { clone, width, height };
}

export function flyToCart(source: HTMLElement | null, fallbackImage?: string | null): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (prefersReducedMotion()) {
    const target = findCartTarget();
    if (target) bumpTarget(target);
    return;
  }

  const { clone } = createFlyClone(source, fallbackImage);
  document.body.appendChild(clone);
  /* اندازه‌گیری پس از اتصال به DOM؛ پیش از آن getBoundingClientRect صفر برمی‌گرداند */
  const startRect = clone.getBoundingClientRect();

  /* یک فریم صبر می‌کنیم تا سبد تازه (نوار شناور سبد) در صفحه ساخته شود */
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const target = findCartTarget();
      if (!target) {
        clone.remove();
        return;
      }
      const targetRect = target.getBoundingClientRect();
      const startX = startRect.left + startRect.width / 2;
      const startY = startRect.top + startRect.height / 2;
      const endX = targetRect.left + targetRect.width / 2;
      const endY = targetRect.top + targetRect.height / 2;
      const dx = endX - startX;
      const dy = endY - startY;
      /* قوس پرواز: کمی بالا می‌رود و بعد به سمت سبد شیرجه می‌زند */
      const lift = Math.min(150, Math.max(56, Math.abs(dx) * 0.22 + 52));

      const animation = clone.animate(
        [
          { transform: "translate3d(0, 0, 0) scale(1) rotate(0deg)", opacity: 1, offset: 0 },
          {
            transform: `translate3d(${dx * 0.42}px, ${Math.min(0, dy * 0.3) - lift}px, 0) scale(.78) rotate(-8deg)`,
            opacity: 1,
            offset: 0.42
          },
          {
            transform: `translate3d(${dx * 0.86}px, ${dy * 0.82}px, 0) scale(.42) rotate(5deg)`,
            opacity: 0.95,
            offset: 0.84
          },
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(.14) rotate(0deg)`, opacity: 0.15, offset: 1 }
        ],
        { duration: FLY_DURATION, easing: "cubic-bezier(.3,.72,.22,1)", fill: "forwards" }
      );

      const finish = () => {
        clone.remove();
        bumpTarget(target);
      };
      animation.addEventListener("finish", finish, { once: true });
      animation.addEventListener("cancel", () => clone.remove(), { once: true });
    });
  });
}
