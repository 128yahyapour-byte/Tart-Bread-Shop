import { BAKERY_STOCK_LABELS, type BakeryProductState } from "@/lib/bakeries";

/** چیپ موجودی محصول: موجود، کم، ناموجود */
export default function StockChip({ state }: { state: BakeryProductState }) {
  const className =
    state === "in"
      ? "bg-tart-green/10 text-tart-green"
      : state === "low"
        ? "bg-tart-gold/20 text-tart-brown"
        : "bg-tart-red/8 text-tart-red-dark";
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${className}`}>
      {BAKERY_STOCK_LABELS[state]}
    </span>
  );
}
