-- ============================================================================
-- ۰۰۲۴ — کمپین و زمان‌بندی کدهای تخفیف
-- کدهای یک کمپین با نام کمپین گروه می‌شوند و بازهٔ شروع/پایان (starts_at و
-- expires_at) که از قبل در جدول بود، در پنل مدیریت و اعتبارسنجی سرور استفاده
-- می‌شود؛ کد خارج از بازه به‌صورت خودکار فعال/غیرفعال دیده می‌شود.
-- ============================================================================

alter table discount_codes
  add column if not exists campaign_name varchar(255);

create index if not exists idx_discount_codes_campaign_name
  on discount_codes(campaign_name)
  where campaign_name is not null;
