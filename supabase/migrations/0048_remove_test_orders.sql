-- ============================================================================
-- ۰۰۴۸ — حذف سفارش‌های آزمایشی ثبت‌شده هنگام بررسی مسیر تسویه
-- سه سفارش با نام «آزمون ثبت سفارش» و شمارهٔ 09155555555 در جریان تست ثبت
-- سفارش ساخته شدند. پیش از حذف، ردیف‌هایی که با cascade پاک نمی‌شوند (دفتر
-- امتیاز، نظرها) پاک می‌شوند و حذف فقط با تطبیق دقیق شمارهٔ سفارش، تلفن و
-- نام انجام می‌شود تا هیچ سفارش واقعی آسیب نبیند.
-- ============================================================================

create temp table _test_orders on commit preserve rows as
  select id from orders
   where order_number in ('NT-1405-0003', 'NT-1405-0004', 'NT-1405-0005')
     and customer_phone = '09155555555'
     and customer_name = 'آزمون ثبت سفارش';

delete from customer_points_ledger where order_id in (select id from _test_orders);
delete from product_reviews where order_id in (select id from _test_orders);
delete from order_items where order_id in (select id from _test_orders);
delete from order_status_history where order_id in (select id from _test_orders);
delete from discount_usage where order_id in (select id from _test_orders);
delete from orders where id in (select id from _test_orders);

drop table _test_orders;
