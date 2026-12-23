import { describe, expect, it } from "vitest";
import {
  quoteWholesaleOrder,
  wholesaleTiersFor,
  wholesaleUnitPrice,
  wholesaleMinOrderFor,
  wholesaleItemsQuantity
} from "@/lib/wholesale-pricing";

const bakery = {
  name: "نانوایی نمونه",
  wholesaleMinOrder: 10,
  products: [
    {
      name: "نان تنوری",
      wholesalePrice: 50_000,
      stock: 30,
      wholesaleTiers: [
        { minQty: 20, price: 45_000 },
        { minQty: 50, price: 40_000 }
      ]
    },
    {
      name: "نان باگت",
      wholesalePrice: 60_000,
      stock: 5
    }
  ]
};

describe("پلکان قیمت عمده", () => {
  it("پلهٔ پایه از قیمت عمده ساخته می‌شود و پله‌ها مرتب می‌مانند", () => {
    const tiers = wholesaleTiersFor(bakery.products[0]);
    expect(tiers[0]).toEqual({ minQty: 1, price: 50_000 });
    expect(tiers.map((tier) => tier.minQty)).toEqual([1, 20, 50]);
  });

  it("محصول بدون پلکان، فقط پلهٔ پایه دارد", () => {
    expect(wholesaleTiersFor(bakery.products[1])).toEqual([{ minQty: 1, price: 60_000 }]);
  });

  it("قیمت واحد با رسیدن به هر پله عوض می‌شود", () => {
    expect(wholesaleUnitPrice(bakery.products[0], 1)).toBe(50_000);
    expect(wholesaleUnitPrice(bakery.products[0], 20)).toBe(45_000);
    expect(wholesaleUnitPrice(bakery.products[0], 50)).toBe(40_000);
    expect(wholesaleUnitPrice(bakery.products[0], 999)).toBe(40_000);
  });

  it("پله‌های نامعتبر فیلتر می‌شوند", () => {
    const tiers = wholesaleTiersFor({ wholesalePrice: 30_000, wholesaleTiers: [{ minQty: 0, price: 10 }, { minQty: 10, price: -5 }, { minQty: 2.5, price: 29_000 }] });
    expect(tiers).toEqual([{ minQty: 1, price: 30_000 }]);
  });
});

describe("محاسبهٔ سفارش عمده", () => {
  it("جمع و قیمت هر ردیف با پلکان تعداد حساب می‌شود", () => {
    const quote = quoteWholesaleOrder(bakery, [{ name: "نان تنوری", quantity: 25 }]);
    expect(quote.ok).toBe(true);
    if (quote.ok) {
      expect(quote.items[0].unitPrice).toBe(45_000);
      expect(quote.subtotal).toBe(25 * 45_000);
      expect(quote.totalQuantity).toBe(25);
      expect(quote.minOrderQty).toBe(10);
    }
  });

  it("حداقل سفارش نانوایی اعمال می‌شود", () => {
    const quote = quoteWholesaleOrder(bakery, [{ name: "نان تنوری", quantity: 5 }]);
    expect(quote.ok).toBe(false);
    if (!quote.ok) {
      expect(quote.message).toContain("حداقل سفارش عمدهٔ این نانوایی ۱۰ عدد است");
      expect(quote.message).toContain("۵ عدد دیگر");
    }
  });

  it("موجودی روز از عبور از سقف جلوگیری می‌کند", () => {
    const quote = quoteWholesaleOrder(bakery, [{ name: "نان باگت", quantity: 6 }]);
    expect(quote.ok).toBe(false);
    if (!quote.ok) expect(quote.message).toContain("موجودی «نان باگت» برای این تعداد کافی نیست");
  });

  it("محصول ناموجود سفارش نمی‌گیرد", () => {
    const quote = quoteWholesaleOrder(bakery, [{ name: "نان تست", quantity: 2 }]);
    if (!quote.ok) expect(quote.message).toContain("در این نانوایی پیدا نشد");
  });

  it("تعداد نامعتبر پیام فارسی روشن دارد", () => {
    const quote = quoteWholesaleOrder(bakery, [{ name: "نان تنوری", quantity: 0 }]);
    expect(quote.ok).toBe(false);
    if (!quote.ok) expect(quote.message).toContain("عدد صحیح و دست‌کم ۱");
  });

  it("تعدادهای تکراری همان محصول جمع می‌شوند", () => {
    const quote = quoteWholesaleOrder(bakery, [
      { name: "نان تنوری", quantity: 10 },
      { name: "نان تنوری", quantity: 10 }
    ]);
    expect(quote.ok).toBe(true);
    if (quote.ok) {
      expect(quote.items).toHaveLength(1);
      expect(quote.items[0].quantity).toBe(20);
      expect(quote.items[0].unitPrice).toBe(45_000);
    }
  });
});

describe("کمک‌های کوچک", () => {
  it("حداقل سفارش نامعتبر به ۱ برمی‌گردد", () => {
    expect(wholesaleMinOrderFor({ wholesaleMinOrder: 0 })).toBe(1);
    expect(wholesaleMinOrderFor({ wholesaleMinOrder: 7.5 })).toBe(1);
    expect(wholesaleMinOrderFor({})).toBe(1);
  });

  it("مجموع تعداد فقط اقلام صحیح را می‌شمارد", () => {
    expect(wholesaleItemsQuantity([{ quantity: 3 }, { quantity: 4 }, { quantity: -1 }, { quantity: 2.5 }])).toBe(7);
  });
});
