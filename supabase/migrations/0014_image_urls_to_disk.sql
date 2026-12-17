-- ============================================================================
-- نشانی تصاویر روی دیسک سرور به‌جای باکت‌های Supabase:
-- هر نشانی مانده از باکت عمومی media به /media/... روی خود اپ بازنویسی می‌شود و
-- مسیر رسیدهای خصوصی در orders به مسیر روی دیسک (بدون نام باکت) درمی‌آید.
-- اجرای دوباره بی‌خطر است.
-- ============================================================================

-- نشانی عمومی تصاویر محصولات -------------------------------------------------
update product_images
set url = regexp_replace(
  regexp_replace(url, '^https?://[^/]+/storage/v1/object/(public|sign)/media/', '/media/'),
  '\?.*$', ''
)
where url ~* '^https?://[^/]+/storage/v1/object/(public|sign)/media/';

update categories
set image_url = regexp_replace(
  regexp_replace(image_url, '^https?://[^/]+/storage/v1/object/(public|sign)/media/', '/media/'),
  '\?.*$', ''
)
where image_url ~* '^https?://[^/]+/storage/v1/object/(public|sign)/media/';

update order_items
set product_image = regexp_replace(
  regexp_replace(product_image, '^https?://[^/]+/storage/v1/object/(public|sign)/media/', '/media/'),
  '\?.*$', ''
)
where product_image ~* '^https?://[^/]+/storage/v1/object/(public|sign)/media/';

update blog_posts
set cover_image = regexp_replace(
  regexp_replace(cover_image, '^https?://[^/]+/storage/v1/object/(public|sign)/media/', '/media/'),
  '\?.*$', ''
)
where cover_image ~* '^https?://[^/]+/storage/v1/object/(public|sign)/media/';

-- مسیر رسیدهای خصوصی: فقط مسیر داخل باکت payment-receipts روی دیسک می‌ماند ------
update orders
set receipt_path = split_part(regexp_replace(receipt_path, '^.*payment-receipts/', ''), '?', 1)
where receipt_path is not null
  and receipt_path ~ '(^https?://|^/?payment-receipts/)';
