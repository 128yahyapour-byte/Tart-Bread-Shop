-- ============================================================================
-- ۰۰۴۰ — پیامک‌های دریافتی و انصراف/فعال‌سازی مجدد دریافت پیامک (لغو11 / 12)
-- صندوق دریافتی فراپیامک هرچند دقیقه یک‌بار همگام و در sms_inbox ذخیره می‌شود؛
-- هر شماره‌ای که «۱۱» یا «لغو11» بفرستد در sms_optouts با وضعیت optout ثبت و
-- دیگر پیامکی نمی‌گیرد، و با ارسال «۱۲» دوباره فعال می‌شود.
-- ============================================================================

create table if not exists sms_inbox (
  id bigint primary key,
  sender_phone varchar(20) not null,
  body text not null,
  action varchar(10),
  received_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sms_inbox_received_at on sms_inbox(received_at desc);

create table if not exists sms_optouts (
  id uuid primary key default gen_random_uuid(),
  phone varchar(20) unique not null,
  status varchar(10) not null default 'optout',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_sms_optouts_status on sms_optouts(status);
