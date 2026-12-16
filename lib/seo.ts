export const SITE_ORIGIN = "https://nantart.ir";

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function titleWithBrand(title: string): string {
  return `${title} | نان تارت کاشمر — TART BREAD`;
}
