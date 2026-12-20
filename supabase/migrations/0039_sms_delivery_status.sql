-- ============================================================================
-- ۰۰۳۹ — استعلام تحویل پیامک‌های فراپیامک
-- برای هر ردیف sms_log که شناسهٔ رهگیری دارد، وضعیت رسیدن به گوشی با
-- GetDeliveries فراپیامک استعلام و در همین ردیف ذخیره می‌شود تا پنل مدیریت
-- «پیامک‌های ارسالی» نشانش بدهد و «ارسال دوباره» نیز نتیجهٔ تازه ثبت کند.
-- ============================================================================

alter table sms_log
  add column if not exists delivery_code integer,
  add column if not exists delivery_status varchar(30),
  add column if not exists delivery_checked_at timestamptz;

create index if not exists idx_sms_log_sent_at on sms_log(sent_at desc);
