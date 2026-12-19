/**
 * ماژول Shop — فروشگاه: محصولات، قیمت، سبد، پرداخت، جست‌وجو و دسته‌بندی.
 * مستقل از ماژول Content؛ منطق مشترک فقط از ماژول Shared می‌آید تا در آینده
 * بدون Content قابل انتقال به اپ اندروید باشد.
 *
 * لایهٔ ناهمگون فعلی در lib/ می‌ماند و آیتم‌های بازطراحی بعدی صفحه‌به‌صفحه به
 * همین پوشه منتقل می‌شوند؛ نبض ماژول همین فایل است. بخش‌های کاملاً ناهمگون و
 * قابل انتقال (کاتالوگ پیش‌فرض و انواع تخفیف) از همین‌جا صادر می‌شوند.
 */

/* کاتالوگ پیش‌فرض آفلاین: دسته‌ها و محصولات پیش‌فرض */
export { fallbackCategories, fallbackProducts } from "@/lib/catalog-fallback";

/* انواع و متن‌های تخفیف — ناهمگون و بدون وابستگی سرور */
export {
  DISCOUNT_TYPES,
  DISCOUNT_TYPE_LABELS,
  DISCOUNT_TYPE_HINTS,
  discountTypeLabel,
  discountTypeHint,
  discountTiers,
  discountRuleText,
  type DiscountRuleInfo,
  type DiscountType
} from "@/lib/discount-types";
