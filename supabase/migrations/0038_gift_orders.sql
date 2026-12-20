-- ============================================================================
-- ۰۰۳۸ — سفارش هدیه (Gift)
-- سفارش می‌تواند هدیهٔ خریدار برای دیگری باشد: نام و تلفن گیرنده، پیام کوتاه
-- روی کارت هدیه، و یک کد دسترسی یکتا (هش‌شده) که با پیامک برای گیرنده ارسال
-- می‌شود تا از همان صفحهٔ پیگیری، وضعیت سفارش و فاکتور بدون مبلغ را ببیند.
-- ============================================================================

alter table orders
  add column if not exists is_gift boolean not null default false,
  add column if not exists gift_recipient_name varchar(120),
  add column if not exists gift_recipient_phone varchar(20),
  add column if not exists gift_message varchar(200),
  add column if not exists gift_access_code_hash varchar(64);

create index if not exists idx_orders_gift_access
  on orders(gift_access_code_hash)
  where is_gift = true and gift_access_code_hash is not null;
