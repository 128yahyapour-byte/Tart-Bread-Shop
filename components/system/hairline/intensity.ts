/** Hairline — intensity mapping (MIT © Lucas Marques, ported from lucasmarkes/hairline). */
export type FigureId = "terrain" | "basket";

export const TABLE: Record<FigureId, readonly [number, number, number]> = {
  terrain: [1.5, 3, 5],
  basket: [8, 16, 28]
};

export const DEFAULT = 0.5;

export function intensity(value: unknown): number {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return DEFAULT;
  return Math.min(1, Math.max(0, n));
}

export function parameter(figure: FigureId, value: unknown): number {
  const [lo, mid, hi] = TABLE[figure];
  const i = intensity(value);
  const v = i <= 0.5 ? lo + (i / 0.5) * (mid - lo) : mid + ((i - 0.5) / 0.5) * (hi - mid);
  return Math.round(v * 1000) / 1000;
}
