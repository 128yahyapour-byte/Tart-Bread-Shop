-- ============================================================================
-- عکس‌های سبک WebP کاتالوگ: نسخهٔ ۸۰۰ پیکسل (زیر ۱۰۰ کیلوبایت) و ۴۸۰ پیکسل
-- فایل‌های JPG سنگین‌تر (تا ۹۸۰ کیلوبایت) از public/content/bread حذف می‌شوند.
-- ============================================================================

update product_images
  set url = regexp_replace(url, '\.jpg$', '.webp')
  where url ~* '^/content/bread/.*\.jpg$';

update product_images
  set url = regexp_replace(url, '\.jpeg$', '.webp')
  where url ~* '^/content/bread/.*\.jpeg$';
