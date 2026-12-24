"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { useCart } from "@/components/cart/CartProvider";
import type { RelatedBread } from "@/lib/related-breads";
import { formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";

/**
 * ردیف «همراه با این نان»: در صفحهٔ محصول بر پایهٔ همان نان و در سبد خرید بر
 * پایهٔ نان‌های داخل سبد پیشنهاد می‌دهد؛ اقلام داخل سبد تکرار نمی‌شوند و با هر
 * تغییر سبد تازه می‌شود.
 */
export default function RelatedBreads({
  productId,
  initialItems = [],
  className = ""
}: {
  productId?: string;
  initialItems?: RelatedBread[];
  className?: string;
}) {
  const { items, ready } = useCart();
  const [suggestions, setSuggestions] = useState<RelatedBread[]>(initialItems);
  const cartIds = useMemo(() => items.map((item) => item.productId), [items]);
  const cartKey = useMemo(() => [...cartIds].sort().join(","), [cartIds]);
  const cartIdSet = useMemo(() => new Set(cartIds), [cartIds]);
  const seedKey = productId ? `p:${productId}` : `c:${cartKey}`;

  useEffect(() => {
    if (!ready) return;
    const seeds = productId ? [productId] : cartIds;
    if (!seeds.length) {
      setSuggestions([]);
      return;
    }
    if (productId && cartIds.length === 0) {
      setSuggestions(initialItems);
      return;
    }
    const params = new URLSearchParams();
    params.set("ids", seeds.join(","));
    params.set("exclude", [...seeds, ...(productId ? cartIds : [])].join(","));
    const controller = new AbortController();
    fetch(`/api/products/related?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result?.ok && Array.isArray(result.items)) setSuggestions(result.items as RelatedBread[]);
      })
      .catch(() => null);
    return () => controller.abort();
    // پیشنهادها فقط با تغییر شناسه‌های سبد (نه تعداد) دوباره گرفته می‌شوند.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, productId, seedKey]);

  const visible = suggestions.filter((bread) => !cartIdSet.has(bread.id) && bread.id !== productId);
  if (!visible.length) return null;

  return (
    <section className={`${className}`} aria-labelledby="related-breads-title">
      <h2 id="related-breads-title" className="mb-4 text-xl font-extrabold">همراه با این نان</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {visible.map((bread) => (
          <article key={bread.id} className="flex flex-col rounded-2xl border border-tart-charcoal/6 bg-white p-3">
            <div className="flex items-start gap-3">
              <Link href={`/products/${bread.slug}`} className="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-xl bg-tart-cream" aria-label={`مشاهدهٔ ${bread.name}`}>
                {bread.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={bread.image} srcSet={breadSrcSet(bread.image)} sizes="64px" alt={bread.name} className="h-full w-full object-contain p-1" loading="lazy" decoding="async" />
                ) : (
                  <span className="font-latin text-[8px] text-tart-brown/60">TART</span>
                )}
              </Link>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold leading-6">
                  <Link href={`/products/${bread.slug}`} className="break-words hover:text-tart-red">{bread.name}</Link>
                </h3>
                <p className="mt-1 font-nums text-[11px] text-tart-muted">
                  {bread.weightGrams ? `${bread.weightGrams.toLocaleString("fa-IR")} گرم` : "وزن پس از تأیید"}
                </p>
                <p className="mt-1 font-nums text-xs font-bold text-tart-red-dark">
                  {bread.price > 0 ? formatToman(bread.price) : "قیمت روز تماس"}
                </p>
              </div>
            </div>
            <AddToCartButton
              productId={bread.id}
              slug={bread.slug}
              name={bread.name}
              price={bread.price}
              image={bread.image}
              minQty={bread.minQty}
              maxQty={bread.maxQty}
              remaining={bread.remaining}
              hasPrice={bread.price > 0}
            />
          </article>
        ))}
      </div>
    </section>
  );
}
