"use client";

import { useMemo } from "react";
import Link from "next/link";
import { faNumber, formatToman } from "@/lib/money";
import { useCart } from "@/components/cart/CartProvider";
import type { HomeProduct } from "@/components/cart/HomeShop";
import BreadConveyorMenu, { type ConveyorDish, type DishTier } from "@/components/store/BreadConveyorMenu";

/** بیشترین نانی که روی نوار جا می‌شود؛ بقیه در فهرست زیر آن می‌آیند */
const MAX_DISHES = 8;
/** نوار با کمتر از این تعداد نان معنی ندارد */
const MIN_DISHES = 3;

/** برچسب‌های فارسی کنترل‌های نوار */
const LABELS = {
  add: "افزودن به سبد",
  close: "بستن",
  previous: "نان قبلی",
  next: "نان بعدی",
  pause: "توقف نوار"
};

/** ردهٔ قیمت ۱ تا ۵ با پخش یکنواخت قیمت‌ها؛ رنگ حلقهٔ هر نان از همین رده می‌آید */
function priceTier(price: number, lowest: number, highest: number): DishTier {
  if (highest <= lowest) return 3;
  const ratio = (price - lowest) / (highest - lowest);
  return Math.min(5, Math.max(1, Math.floor(ratio * 5) + 1)) as DishTier;
}

/** نان‌هایی که همین امروز می‌شود سفارش داد و عکس دارند */
function orderableToday(product: HomeProduct): boolean {
  if (!product.imageUrl || product.price <= 0) return false;
  if (!product.availableToday || product.remaining === 0) return false;
  return product.remaining < 0 || product.remaining >= product.minQty;
}

/**
 * ویترین گردان صفحهٔ اصلی: نان‌های واقعی امروز روی نوار می‌چرخند و
 * انتخاب هر نان همان سبد خرید فروشگاه را پر می‌کند.
 * تا وقتی عکس‌های تازهٔ نان برسد، عکس‌های فعلی با پس‌زمینهٔ خودشان
 * روی بشقاب‌های گرد نوار می‌نشینند و پس‌زمینه‌شان حذف نمی‌شود.
 */
export default function BreadSpotlight({ products }: { products: HomeProduct[] }) {
  const { add } = useCart();

  const shown = useMemo(() => products.filter(orderableToday).slice(0, MAX_DISHES), [products]);

  const { dishes, byId } = useMemo(() => {
    const prices = shown.map((product) => product.price);
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const map = new Map<string, HomeProduct>();
    const list: ConveyorDish[] = shown.map((product) => {
      map.set(product.id, product);
      const details: string[] = [];
      if (product.categoryName) details.push(product.categoryName);
      details.push(product.remaining > 0 ? `${faNumber(product.remaining)} عدد باقی‌مانده` : "موجود امروز");
      return {
        id: product.id,
        name: product.name,
        description: product.description ?? undefined,
        price: formatToman(product.price),
        tier: priceTier(product.price, lowest, highest),
        image: product.imageUrl as string,
        details
      };
    });
    return { dishes: list, byId: map };
  }, [shown]);

  if (dishes.length < MIN_DISHES) return null;

  function addDish(dish: ConveyorDish) {
    const product = byId.get(dish.id);
    if (!product) return;
    add(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        maxQty: Math.max(1, Math.min(product.maxQty, product.remaining < 0 ? product.maxQty : product.remaining)),
        image: product.imageUrl
      },
      product.minQty
    );
  }

  return (
    <div className="px-3 pt-4 sm:px-5">
      <BreadConveyorMenu
        items={dishes}
        legend={{}}
        eyebrow="نان تازهٔ روز · تحویل حضوری یا پیک کاشمر"
        heading="ویترین امروز نان تارت"
        caption="نوار را بچرخان و روی هر نانی که خواستی بایست؛ یا با دکمه‌ها یکی‌یکی جلو برو."
        autoplay
        interval={3400}
        labels={LABELS}
        onAdd={addDish}
        className="rounded-[26px] border border-tart-line shadow-[0_18px_50px_-34px_rgba(23,19,16,.55)]"
        action={
          <Link
            href="/products"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-tart-red px-5 text-sm font-bold text-white shadow-[0_14px_28px_-14px_rgba(201,31,31,.8)] transition-colors hover:bg-tart-red-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-accent"
          >
            همهٔ نان‌ها
          </Link>
        }
      />
    </div>
  );
}
