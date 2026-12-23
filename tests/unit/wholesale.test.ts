import { describe, expect, it } from "vitest";
import {
  WHOLESALE_METHOD_LABELS,
  WHOLESALE_PAYMENT_METHODS,
  isWholesaleOutstanding
} from "@/lib/wholesale";

describe("روش‌های پرداخت عمده", () => {
  it("هر روش برچسب فارسی دارد", () => {
    for (const method of WHOLESALE_PAYMENT_METHODS) {
      expect(WHOLESALE_METHOD_LABELS[method]).toBeTruthy();
    }
  });

  it("روش آنلاین و اعتباری هر دو جزو روش‌ها هستند", () => {
    expect(WHOLESALE_PAYMENT_METHODS).toContain("online");
    expect(WHOLESALE_PAYMENT_METHODS).toContain("wholesale_credit");
  });
});

describe("isWholesaleOutstanding", () => {
  it("پرداخت‌نشدهٔ فعال، مانده است", () => {
    expect(isWholesaleOutstanding({ payment_status: "unpaid", status: "confirmed" })).toBe(true);
    expect(isWholesaleOutstanding({ payment_status: "pending", status: "new" })).toBe(true);
  });

  it("پرداخت‌شده مانده نیست", () => {
    expect(isWholesaleOutstanding({ payment_status: "paid", status: "confirmed" })).toBe(false);
  });

  it("بازگشت‌وجه مانده نیست", () => {
    expect(isWholesaleOutstanding({ payment_status: "refunded", status: "delivered" })).toBe(false);
  });

  it("لغوشده و برگشتی مانده نیستند حتی اگر پرداخت تسویه نشده باشد", () => {
    expect(isWholesaleOutstanding({ payment_status: "unpaid", status: "cancelled" })).toBe(false);
    expect(isWholesaleOutstanding({ payment_status: "unpaid", status: "returned" })).toBe(false);
  });
});
