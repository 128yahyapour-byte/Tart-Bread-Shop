"use client";

import { useCart } from "@/components/cart/CartProvider";

/** نشان تعداد سبد در سربرگ */
export default function CartBadge() {
  const { count, ready } = useCart();
  return (
    <span className="shrink-0 rounded-full bg-tart-red px-2.5 py-1 font-nums text-[10px] font-bold text-white">
      {ready ? count.toLocaleString("fa-IR") : "۰"}
    </span>
  );
}
