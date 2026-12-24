import { describe, expect, it } from "vitest";
import { otpSchema } from "@/lib/validation";

describe("otpSchema", () => {
  it("کد شش‌رقمی لاتین را می‌پذیرد", () => {
    expect(otpSchema.parse("123456")).toBe("123456");
  });

  it("کد نوشته‌شده با ارقام فارسی را هم می‌پذیرد", () => {
    expect(otpSchema.parse("۱۲۳۴۵۶")).toBe("123456");
  });

  it("کد نوشته‌شده با ارقام عربی و خط تیره/فاصله را هم می‌پذیرد", () => {
    expect(otpSchema.parse("١٢٣-٤٥٦")).toBe("123456");
  });

  it("کد ناقص یا حروف را رد می‌کند", () => {
    expect(otpSchema.safeParse("12345").success).toBe(false);
    expect(otpSchema.safeParse("abcdef").success).toBe(false);
    expect(otpSchema.safeParse("").success).toBe(false);
  });
});
