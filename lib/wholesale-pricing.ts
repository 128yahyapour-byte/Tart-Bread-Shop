export interface WholesalePriceTier {
  minQty: number;
  price: number;
}

export interface WholesaleDeliveryZone {
  id: string;
  name: string;
}

export interface WholesaleDeliveryWindow {
  id: string;
  label: string;
  start: string;
  end: string;
  capacity: number;
  zoneIds: string[];
}

export interface WholesaleConfig {
  deliveryZones: WholesaleDeliveryZone[];
  deliveryWindows: WholesaleDeliveryWindow[];
}

export type WholesaleProductLike = {
  bread?: string;
  name: string;
  wholesalePrice: number;
  stock?: number;
  wholesaleTiers?: WholesalePriceTier[];
};

export type WholesaleBakeryLike = {
  slug?: string;
  name?: string;
  wholesaleMinOrder?: number;
  products: WholesaleProductLike[];
};

export type WholesaleQuoteItem = {
  bread: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  tierMinQty: number;
};

export type WholesaleQuote =
  | {
      ok: true;
      items: WholesaleQuoteItem[];
      totalQuantity: number;
      subtotal: number;
      minOrderQty: number;
    }
  | { ok: false; message: string };

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function wholesaleFaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

/** حداقل تعداد سفارش عمدهٔ هر نانوایی (پیش‌فرض ۱ عدد) */
export function wholesaleMinOrderFor(bakery: Pick<WholesaleBakeryLike, "wholesaleMinOrder">): number {
  const value = Number(bakery.wholesaleMinOrder ?? 1);
  return Number.isInteger(value) && value >= 1 ? value : 1;
}

/** پلکان‌های قیمت عمدهٔ یک محصول بر اساس تعداد؛ پلهٔ پایه از قیمت عمده ساخته می‌شود */
export function wholesaleTiersFor(product: Pick<WholesaleProductLike, "wholesalePrice" | "wholesaleTiers">): WholesalePriceTier[] {
  const configured = (product.wholesaleTiers ?? []).filter(
    (tier) => Number.isInteger(tier.minQty) && tier.minQty >= 1 && Number.isInteger(tier.price) && tier.price >= 1
  );
  const source = configured.length ? configured : [{ minQty: 1, price: product.wholesalePrice }];
  const byMinQty = new Map<number, number>();
  for (const tier of source) byMinQty.set(tier.minQty, tier.price);
  const tiers = [...byMinQty.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([minQty, price]) => ({ minQty, price }));
  if (!tiers.some((tier) => tier.minQty === 1)) {
    tiers.unshift({ minQty: 1, price: product.wholesalePrice });
  }
  return tiers;
}

/** قیمت واحد عمده برای تعداد انتخاب‌شده بر اساس پلکان قیمت */
export function wholesaleUnitPrice(
  product: Pick<WholesaleProductLike, "wholesalePrice" | "wholesaleTiers">,
  quantity: number
): number {
  const tiers = wholesaleTiersFor(product);
  let unitPrice = tiers[0].price;
  for (const tier of tiers) {
    if (quantity >= tier.minQty) unitPrice = tier.price;
  }
  return unitPrice;
}

/** پلهٔ فعال برای تعداد انتخاب‌شده */
export function wholesaleTierForQuantity(
  product: Pick<WholesaleProductLike, "wholesalePrice" | "wholesaleTiers">,
  quantity: number
): WholesalePriceTier {
  const tiers = wholesaleTiersFor(product);
  let active = tiers[0];
  for (const tier of tiers) {
    if (quantity >= tier.minQty) active = tier;
  }
  return active;
}

/** برچسب بازهٔ تعداد یک پلکان قیمت عمده: «۱ تا ۱۹ عدد»، «۲۰ تا ۴۹ عدد» یا «۵۰ عدد و بیشتر» */
export function wholesaleTierRangeLabel(tiers: WholesalePriceTier[], index: number): string {
  const tier = tiers[index];
  if (!tier) return "";
  const next = tiers[index + 1];
  const from = wholesaleFaDigits(tier.minQty);
  if (!next) return `${from} عدد و بیشتر`;
  if (next.minQty === tier.minQty + 1) return `${from} عدد`;
  return `${from} تا ${wholesaleFaDigits(next.minQty - 1)} عدد`;
}

/** مجموع تعداد اقلام یک سفارش عمده */
export function wholesaleItemsQuantity(items: { quantity: number }[]): number {
  return items.reduce((sum, item) => sum + (Number.isInteger(item.quantity) && item.quantity > 0 ? item.quantity : 0), 0);
}

/** برچسب زمانی بازهٔ ارسال عمده */
export function wholesaleWindowTimeLabel(window: Pick<WholesaleDeliveryWindow, "start" | "end">): string {
  return `${wholesaleFaDigits(window.start)} تا ${wholesaleFaDigits(window.end)}`;
}

/** نام محدوده‌های پوشش‌داده‌شدهٔ یک بازهٔ ارسال */
export function wholesaleWindowZoneNames(
  window: Pick<WholesaleDeliveryWindow, "zoneIds">,
  zones: WholesaleDeliveryZone[]
): string[] {
  const names = new Map(zones.map((zone) => [zone.id, zone.name]));
  return window.zoneIds.map((zoneId) => names.get(zoneId) ?? zoneId);
}

export function findWholesaleWindow(
  windows: WholesaleDeliveryWindow[],
  id: string
): WholesaleDeliveryWindow | null {
  return windows.find((window) => window.id === id) ?? null;
}

/** محاسبهٔ قیمت سفارش عمده با پلکان تعداد و بررسی حداقل سفارش نانوایی */
export function quoteWholesaleOrder(
  bakery: WholesaleBakeryLike,
  requested: { name: string; quantity: number }[]
): WholesaleQuote {
  const minOrderQty = wholesaleMinOrderFor(bakery);
  const quantities = new Map<string, number>();
  for (const item of requested) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return { ok: false, message: `تعداد «${item.name}» باید عدد صحیح و دست‌کم ۱ باشد.` };
    }
    const next = (quantities.get(item.name) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(next) || next > 100_000) {
      return { ok: false, message: "تعداد یکی از محصولات بیش از حد مجاز است." };
    }
    quantities.set(item.name, next);
  }
  if (!quantities.size) {
    return { ok: false, message: "دست‌کم یک محصول برای سفارش عمده انتخاب کنید." };
  }

  const items: WholesaleQuoteItem[] = [];
  let totalQuantity = 0;
  let subtotal = 0;
  for (const [name, quantity] of quantities) {
    const product = bakery.products.find((entry) => entry.name === name);
    if (!product) {
      return { ok: false, message: `محصول «${name}» در این نانوایی پیدا نشد؛ صفحه را تازه کنید.` };
    }
    if (product.stock !== undefined && product.stock <= 0) {
      return { ok: false, message: `«${product.name}» امروز در این نانوایی موجود نیست.` };
    }
    if (product.stock !== undefined && quantity > product.stock) {
      return {
        ok: false,
        message: `موجودی «${product.name}» برای این تعداد کافی نیست؛ حداکثر ${wholesaleFaDigits(product.stock)} عدد.`
      };
    }
    const tier = wholesaleTierForQuantity(product, quantity);
    const unitPrice = tier.price;
    const lineTotal = unitPrice * quantity;
    if (!Number.isSafeInteger(lineTotal)) {
      return { ok: false, message: "مبلغ یکی از اقلام سفارش عمده بیش از حد مجاز است." };
    }
    items.push({
      bread: product.bread ?? "other",
      name: product.name,
      quantity,
      unitPrice,
      lineTotal,
      tierMinQty: tier.minQty
    });
    totalQuantity += quantity;
    subtotal += lineTotal;
  }

  if (totalQuantity < minOrderQty) {
    return {
      ok: false,
      message: `حداقل سفارش عمدهٔ این نانوایی ${wholesaleFaDigits(minOrderQty)} عدد است؛ ${wholesaleFaDigits(
        minOrderQty - totalQuantity
      )} عدد دیگر انتخاب کنید.`
    };
  }

  return { ok: true, items, totalQuantity, subtotal, minOrderQty };
}
