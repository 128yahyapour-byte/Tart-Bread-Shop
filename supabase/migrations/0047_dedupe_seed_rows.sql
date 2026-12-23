-- ============================================================================
-- 0047 — پاک‌سازی ردیف‌های تکراری حاصل از اجرای چندبارهٔ seed
-- سه جدولِ seed کلید یکتا نداشتند (پرسش‌های متداول، بازخوردها، محدوده‌های ارسال)؛
-- با هر بار اجرای seed یک نسخهٔ دیگر اضافه شده بود. قدیمی‌ترین ردیف هر گروه
-- می‌ماند، ارجاع‌های سفارش‌ها و اشتراک‌ها به همان منتقل می‌شوند و بقیه حذف
-- می‌شوند. این فایل idempotent است و اجرای دوباره‌اش بی‌اثر خواهد بود.
-- ============================================================================

-- ۱) پرسش‌های متداول: یک ردیف برای هر پرسش -------------------------------
delete from faqs f
using (
  select id,
         row_number() over (partition by question order by created_at nulls last, id) as rn
  from faqs
) d
where f.id = d.id and d.rn > 1;

-- ۲) بازخوردها: یک ردیف برای هر (نام، متن) --------------------------------
delete from testimonials t
using (
  select id,
         row_number() over (partition by customer_name, content order by created_at nulls last, id) as rn
  from testimonials
) d
where t.id = d.id and d.rn > 1;

-- ۳) محدوده‌های ارسال: یک ردیف برای هر (نام، هزینهٔ پایه، هزینهٔ هر کیلومتر) --
--    اول ارجاع‌ها به ردیف باقی‌مانده منتقل می‌شوند.
update orders o
   set delivery_zone_id = d.keeper
  from (
    select id as dup,
           first_value(id) over w as keeper,
           row_number() over w as rn
    from delivery_zones
    window w as (partition by name, base_cost, coalesce(per_km_cost, 0) order by sort_order nulls last, id)
  ) d
 where d.rn > 1 and o.delivery_zone_id = d.dup;

update bread_subscriptions s
   set delivery_zone_id = d.keeper
  from (
    select id as dup,
           first_value(id) over w as keeper,
           row_number() over w as rn
    from delivery_zones
    window w as (partition by name, base_cost, coalesce(per_km_cost, 0) order by sort_order nulls last, id)
  ) d
 where d.rn > 1 and s.delivery_zone_id = d.dup;

delete from delivery_zones z
using (
  select id as dup
  from (
    select id,
           row_number() over (partition by name, base_cost, coalesce(per_km_cost, 0) order by sort_order nulls last, id) as rn
    from delivery_zones
  ) x
  where x.rn > 1
) d
where z.id = d.dup;
