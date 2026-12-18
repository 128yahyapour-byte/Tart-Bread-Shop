-- ============================================================================
-- ۰۰۳۲ — وضعیت «ارسال» برای درخواست‌های عمده‌فروشی
-- پنل هر نانوایی (/bakery) روند وضعیت را «تأییدشده → در حال آماده‌سازی →
-- آماده → ارسال → تحویل» جلو می‌برد؛ مقدار shipped به محدودیت وضعیت اضافه
-- می‌شود تا مرحلهٔ «ارسال» ثبت شود.
-- ============================================================================

alter table b2b_requests drop constraint if exists b2b_requests_status_check;
alter table b2b_requests add constraint b2b_requests_status_check
  check (status in ('new', 'accepted', 'preparing', 'ready', 'shipped', 'delivered', 'rejected'));

create index if not exists idx_b2b_requests_bakery_status
  on b2b_requests(bakery_slug, status, delivery_date);
