/**
 * عکس‌های کاتالوگ نان به دو اندازهٔ WebP در public/content/bread ذخیره شده‌اند:
 * نسخهٔ اصلی ۸۰۰ پیکسل (زیر ۱۰۰ کیلوبایت) و نسخهٔ سبک ۴۸۰ پیکسل برای موبایل.
 */
export function breadSrcSet(url?: string | null): string | undefined {
  if (!url || !/^\/content\/bread\/[^/]+\.webp$/i.test(url)) return undefined;
  return `${url.replace(/\.webp$/i, "-480.webp")} 480w, ${url} 800w`;
}
