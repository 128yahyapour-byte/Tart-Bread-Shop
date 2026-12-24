-- ============================================================================
-- ۰۰۴۹ — حذف آخرین سفارش آزمایشی (NT-1405-0005)
-- این سفارش از فرم تسویه ثبت شد و نام مشتری در آن «آزمون ثبت» نوشته شده بود،
-- پس شرط نام در migration 0048 آن را نگرفت. همان ترتیب پاک‌سازی امن تکرار
-- می‌شود؛ تطبیق با شمارهٔ سفارش، تلفن و شروع نام «آزمون» انجام می‌گیرد.
-- ============================================================================

create temp table _test_orders on commit preserve rows as
  select id from orders
   where order_number = 'NT-1405-0005'
     and customer_phone = '09155555555'
     and customer_name like 'آزمون%';

delete from customer_points_ledger where order_id in (select id from _test_orders);
delete from product_reviews where order_id in (select id from _test_orders);
delete from order_items where order_id in (select id from _test_orders);
delete from order_status_history where order_id in (select id from _test_orders);
delete from discount_usage where order_id in (select id from _test_orders);
delete from orders where id in (select id from _test_orders);

drop table _test_orders;
