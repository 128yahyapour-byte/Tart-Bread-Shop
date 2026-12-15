-- ============================================================================
-- NAN TART — قفل‌کردن بقیهٔ جدول‌ها برای دسترسی ناشناس
-- احراز هویت سفارشی با سشن سروری است؛ جدول‌های حساس فقط از طریق کلید سرویس
-- (سمت سرور) قابل خواندن/نوشتن‌اند و برای anon کاملاً بسته‌اند.
-- ============================================================================
alter table admin_users          enable row level security;
alter table customers            enable row level security;
alter table customer_addresses   enable row level security;
alter table orders               enable row level security;
alter table order_items          enable row level security;
alter table order_status_history enable row level security;
alter table discount_codes       enable row level security;
alter table discount_usage       enable row level security;
alter table product_reviews      enable row level security;
alter table favorites            enable row level security;
alter table notifications        enable row level security;
alter table otp_codes            enable row level security;
alter table sessions             enable row level security;
alter table audit_log            enable row level security;
alter table delivery_persons     enable row level security;
alter table sms_log              enable row level security;
