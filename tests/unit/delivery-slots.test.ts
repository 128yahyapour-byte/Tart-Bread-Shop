import { describe, expect, it } from "vitest";
import { DELIVERY_METHODS, DELIVERY_SLOTS, isDeliveryDate, isDeliveryMethod } from "@/lib/delivery-slots";

describe("روش تحویل", () => {
  it("فقط حضوری و پیک معتبرند", () => {
    expect(isDeliveryMethod("pickup")).toBe(true);
    expect(isDeliveryMethod("courier")).toBe(true);
    expect(isDeliveryMethod("drone")).toBe(false);
    expect(isDeliveryMethod(null)).toBe(false);
  });
});

describe("بازه‌های تحویل", () => {
  it("سه بازهٔ صبح، ظهر و عصر دارد", () => {
    expect(DELIVERY_SLOTS).toHaveLength(3);
    expect(DELIVERY_SLOTS[0]).toContain("صبح");
    expect(DELIVERY_SLOTS[2]).toContain("عصر");
  });
});

describe("isDeliveryDate", () => {
  it("تاریخ واقعی معتبر است", () => {
    expect(isDeliveryDate("2026-12-22")).toBe(true);
  });

  it("تاریخ جعلی رد می‌شود", () => {
    expect(isDeliveryDate("2026-02-30")).toBe(false);
    expect(isDeliveryDate("abcdef")).toBe(false);
    expect(isDeliveryDate("")).toBe(false);
  });
});
