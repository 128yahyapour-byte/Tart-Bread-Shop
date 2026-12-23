import { describe, expect, it } from "vitest";
import {
  LOYALTY_SILVER_THRESHOLD,
  LOYALTY_GOLD_THRESHOLD,
  loyaltyTierForSpend,
  loyaltyNextTier,
  loyaltyTierProgressPercent,
  loyaltyMultiplierLabel
} from "@/lib/loyalty";

describe("سطح وفاداری بر پایهٔ خرج خالص پرداخت‌شده", () => {
  it("آستانه‌ها با قرارداد محصول هم‌خوان‌اند", () => {
    expect(LOYALTY_SILVER_THRESHOLD).toBe(5_000_000);
    expect(LOYALTY_GOLD_THRESHOLD).toBe(15_000_000);
  });

  it("خرج کم از آستانه عادی است", () => {
    expect(loyaltyTierForSpend(0)).toBe("standard");
    expect(loyaltyTierForSpend(4_999_999)).toBe("standard");
  });

  it("مرز آستانه خودش سطح را می‌گیرد", () => {
    expect(loyaltyTierForSpend(5_000_000)).toBe("silver");
    expect(loyaltyTierForSpend(15_000_000)).toBe("gold");
  });
});

describe("سطح بعدی و فاصله تا آن", () => {
  it("عادی به نقره و نقره به طلایی می‌رود", () => {
    expect(loyaltyNextTier(1_000_000).nextTier).toBe("silver");
    expect(loyaltyNextTier(1_000_000).remaining).toBe(4_000_000);
    expect(loyaltyNextTier(6_000_000).nextTier).toBe("gold");
    expect(loyaltyNextTier(6_000_000).remaining).toBe(9_000_000);
  });

  it("طلایی سطح بعدی ندارد", () => {
    const next = loyaltyNextTier(20_000_000);
    expect(next.nextTier).toBeNull();
    expect(next.remaining).toBe(0);
  });
});

describe("درصد پیشرفت سطح", () => {
  it("عادی از صفر شروع می‌شود و نقره از آستانهٔ نقره", () => {
    expect(loyaltyTierProgressPercent(0)).toBe(0);
    // عادی: نصف راه تا نقره
    expect(loyaltyTierProgressPercent(2_500_000)).toBe(50);
    // نقره: پنج میلیون از ده میلیون فاصلهٔ نقره تا طلایی
    expect(loyaltyTierProgressPercent(10_000_000)).toBe(50);
  });

  it("طلایی همیشه کامل است و مقادیر بیرون بازه کلمپ می‌شوند", () => {
    expect(loyaltyTierProgressPercent(20_000_000)).toBe(100);
    expect(loyaltyTierProgressPercent(-1)).toBe(0);
  });
});

describe("برچسب ضریب امتیاز", () => {
  it("عادی بدون ضریب است و نقره/طلایی ضریب فارسی دارند", () => {
    expect(loyaltyMultiplierLabel("standard")).toBe("بدون ضریب");
    expect(loyaltyMultiplierLabel("silver")).toContain("۱٫۲۵");
    expect(loyaltyMultiplierLabel("gold")).toContain("۱٫۵");
  });
});
