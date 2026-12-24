"use client";

import {
  forwardRef, useCallback, useEffect, useLayoutEffect, useRef,
  type ComponentPropsWithoutRef, type ForwardRefExoticComponent, type RefAttributes
} from "react";
import { createFigure, HAIRLINE_FIGURES, type HairlineFigureName, type HairlineOptions, type Figure } from "./hairline";

/**
 * Hairline figures as React components — ported from @lucasmarkes/hairline (MIT).
 * Renders an empty 5:4 box on the server and mounts the figure on the client,
 * answering the pointer with isometric hairline drawings; reduced motion rests.
 */
export type HairlineFigureProps = HairlineOptions & { figure: HairlineFigureName } & Omit<ComponentPropsWithoutRef<"div">, "children" | keyof HairlineOptions | "figure">;
/* خودِ کامپوننت‌های ساخته‌شده نام شکل را در closure دارند و figure را از پراپ نمی‌گیرند. */
type HairlineComponentProps = Omit<HairlineFigureProps, "figure">;
type HairlineComponent = ForwardRefExoticComponent<HairlineComponentProps & RefAttributes<HTMLDivElement>>;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function make(name: string, figure: HairlineFigureName): HairlineComponent {
  const Component = forwardRef<HTMLDivElement, HairlineComponentProps>(function Hairline(props, ref) {
    const { intensity, theme, label, onRead, play, style, "aria-label": ariaLabel, ...attrs } = props;
    const named = label ?? ariaLabel;

    const el = useRef<HTMLDivElement | null>(null);
    const handle = useRef<Figure | null>(null);
    const read = useRef(onRead);
    const set = useCallback((node: HTMLDivElement | null) => {
      el.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    }, [ref]);

    useIsoLayoutEffect(() => { read.current = onRead; });

    useIsoLayoutEffect(() => {
      if (!el.current) return;
      const f = createFigure(figure, el.current, {
        intensity, theme, label: named, play,
        onRead: (text) => read.current?.(text)
      });
      handle.current = f;
      return () => { f.destroy(); handle.current = null; };
      // mounts once; option changes reach the running figure below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useIsoLayoutEffect(() => {
      handle.current?.update({ intensity, theme, label: named, play });
    }, [intensity, theme, named, play]);

    return (
      <div
        {...attrs}
        ref={set}
        role="img"
        aria-label={named ?? HAIRLINE_FIGURES[figure].label}
        style={{ aspectRatio: "5 / 4", ...style }}
      />
    );
  });
  Component.displayName = name;
  return Component;
}

export const Terrain = make("Terrain", "terrain");
export const Basket = make("Basket", "basket");

export type HairlineFigureComponentProps = HairlineFigureProps & { figure: HairlineFigureName };

export default function HairlineFigure({ figure, ...props }: HairlineFigureComponentProps) {
  return figure === "basket" ? <Basket {...props} /> : <Terrain {...props} />;
}
