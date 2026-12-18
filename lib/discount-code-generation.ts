import { randomInt } from "node:crypto";
import {
  DISCOUNT_CODE_ALPHABET,
  isGeneratedDiscountCode,
  normalizeDiscountPrefix
} from "@/lib/discount-campaigns";

/** ساخت کدهای تصادفی یکتای یک کمپین با پیشوند و طول مشخص */
export function generateDiscountCodes(
  prefixValue: string,
  count: number,
  randomLength: number,
  existing: Set<string> = new Set()
): string[] {
  const prefix = normalizeDiscountPrefix(prefixValue);
  const used = new Set(existing);
  const codes: string[] = [];

  for (let index = 0; index < count; index += 1) {
    let chosen = "";
    for (let attempt = 0; attempt < 250; attempt += 1) {
      let suffix = "";
      for (let position = 0; position < randomLength; position += 1) {
        suffix += DISCOUNT_CODE_ALPHABET[randomInt(DISCOUNT_CODE_ALPHABET.length)];
      }
      const candidate = `${prefix}${suffix}`;
      if (!used.has(candidate)) {
        chosen = candidate;
        break;
      }
    }
    if (!chosen) throw new Error("ساخت کد یکتا انجام نشد؛ دوباره تلاش کنید.");
    used.add(chosen);
    codes.push(chosen);
  }

  return codes;
}

/** بررسی کدهای پیش‌نمایش‌شده پیش از ذخیره: طول، پیشوند، تعداد و یکتایی */
export function validateGeneratedCodes(
  values: unknown,
  prefixValue: string,
  count: number,
  randomLength: number
): string[] | null {
  if (!Array.isArray(values) || values.length !== count) return null;
  const prefix = normalizeDiscountPrefix(prefixValue);
  const codes = values.map((value) => String(value ?? "").trim().toUpperCase());
  const unique = new Set(codes);
  if (unique.size !== count) return null;
  for (const code of codes) {
    if (code.length > 50 || !isGeneratedDiscountCode(code, prefix, randomLength)) return null;
  }
  return codes;
}
