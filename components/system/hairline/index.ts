import { create, type Figure, type HairlineOptions } from "./mount";
import { mount as terrainMount } from "./figures/terrain";
import { mount as basketMount } from "./figures/basket";

export type { HairlineOptions, Figure } from "./mount";

export const HAIRLINE_FIGURES = {
  terrain: {
    id: "terrain",
    label: "زمینهٔ برجسته‌ها که با اشاره بلند می‌شوند",
    rest: "rest",
    engine: terrainMount
  },
  basket: {
    id: "basket",
    label: "سبد سیمی خالی که با اشاره کج می‌شود",
    rest: "rest",
    engine: basketMount
  }
} as const;

export type HairlineFigureName = keyof typeof HAIRLINE_FIGURES;

export function createFigure(figure: HairlineFigureName, el: HTMLElement, options?: HairlineOptions): Figure {
  return create(HAIRLINE_FIGURES[figure], el, options);
}
