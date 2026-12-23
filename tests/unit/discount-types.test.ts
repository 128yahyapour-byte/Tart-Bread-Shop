import { describe, expect, it } from "vitest";
import {
  discountRuleText,
  discountTiers,
  discountTypeLabel,
  DISCOUNT_TYPES
} from "@/lib/discount-types";

describe("پارس پله‌های تخفیف پله‌ای", () => {
  it("پله‌ها را بر اساس حداقل تعداد مرتب می‌کند", () => {
    const tiers = discountTiers({ type: "tier", tier_rules: [{ minQty: 20, percent: 10 }, { minQty: 5, percent: 5 }] });
    expect(tiers).toEqual([
      { minQty: 5, percent: 5 },
      { minQty: 20, percent: 10 }
    ]);
  });

  it("ورودی نامعتبر را نادیده می‌گیرد", () => {
    expect(discountTiers({ tier_rules: [null, "x", { minQty: 0, percent: 10 }, { minQty: 3, percent: -2 }, { minQty: 2.5, percent: 5 }] })).toEqual([]);
    expect(discountTiers(null)).toEqual([]);
    expect(discountTiers({ tier_rules: "not-array" })).toEqual([]);
  });

  it("اعداد متنی را عدد می‌کند", () => {
    expect(discountTiers({ tier_rules: [{ minQty: "10", percent: "15" }] })).toEqual([{ minQty: 10, percent: 15 }]);
  });
});

describe("برچسب و متن توضیح انواع تخفیف", () => {
  it("همهٔ انواع شناخته‌شده برچسب فارسی دارند", () => {
    for (const type of DISCOUNT_TYPES) {
      expect(discountTypeLabel(type)).not.toBe("تخفیف");
    }
    expect(discountTypeLabel("unknown")).toBe("تخفیف");
    expect(discountTypeLabel(undefined)).toBe("تخفیف");
  });

  it("متن توضیح درصدی و ثابت مبلغ را با عدد فارسی می‌سازد", () => {
    expect(discountRuleText({ type: "percent", value: 15 })).toContain("٪ تخفیف");
    expect(discountRuleText({ type: "fixed", value: 50000 })).toContain("تومان تخفیف");
  });

  it("متن بخر و ببر تعدادها را می‌گوید", () => {
    const text = discountRuleText({ type: "bogo", buy_qty: 3, free_qty: 1 });
    expect(text).toContain("بخر ۳");
    expect(text).toContain("۱ رایگان");
  });

  it("متن پله‌ای پله‌ها را مرتب فهرست می‌کند", () => {
    const text = discountRuleText({ type: "tier", tier_rules: [{ minQty: 20, percent: 12 }, { minQty: 5, percent: 5 }] });
    expect(text.indexOf("۵ عدد")).toBeLessThan(text.indexOf("۲۰ عدد"));
  });

  it("پیک رایگان و خوش‌آمد توضیح دارند", () => {
    expect(discountRuleText({ type: "free_delivery" })).toContain("پیک رایگان");
    expect(discountRuleText({ type: "welcome", value: 10000 })).toContain("خوش‌آمد");
    expect(discountRuleText(null)).toBe("");
  });
});
