/**
 * عکس‌های محصول به دو اندازهٔ WebP ذخیره می‌شوند: نسخهٔ ۸۰۰ پیکسل (زیر ۲۰۰ کیلوبایت)
 * و نسخهٔ سبک ۴۸۰ پیکسل برای موبایل؛ چه عکس‌های کاتالوگ در public/content/bread و
 * چه عکس‌های آپلودشده در /media/products.
 */
export function breadSrcSet(url?: string | null): string | undefined {
  if (!url || !/^\/(?:content\/bread|media\/products)\/[^/]+\.webp$/i.test(url)) return undefined;
  return `${url.replace(/\.webp$/i, "-480.webp")} 480w, ${url} 800w`;
}
