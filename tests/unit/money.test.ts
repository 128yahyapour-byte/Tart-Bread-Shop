import { describe, expect, it } from "vitest";
import { faNumber, formatToman } from "@/lib/money";

describe("formatToman", () => {
  it("مبلغ را با ارقام فارسی و واحد نشان می‌دهد", () => {
    expect(formatToman(80000)).toBe("۸۰٬۰۰۰ تومان");
  });

  it("بدون واحد فقط عدد فارسی می‌دهد", () => {
    expect(formatToman(80000, false)).toBe("۸۰٬۰۰۰");
  });

  it("برای مبلغ نامشخص پیام مجتمع را می‌دهد", () => {
    expect(formatToman(null)).toBe("پس از تأیید مجتمع");
    expect(formatToman(undefined)).toBe("پس از تأیید مجتمع");
  });

  it("صفر را بدون پیام مجتمع نشان می‌دهد", () => {
    expect(formatToman(0)).toBe("۰ تومان");
  });
});

describe("faNumber", () => {
  it("ارقام فارسی بدون جداکنندهٔ هزارگان", () => {
    expect(faNumber(1234)).toBe("۱۲۳۴");
    expect(faNumber("۹")).toBe("۹");
  });
});
