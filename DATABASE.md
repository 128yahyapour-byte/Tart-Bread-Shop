# پایگاه‌دادهٔ نان تارت

Postgres پروژهٔ Supabase (پلن رایگان) با متغیر محیطی `DATABASE_URL`؛ دیتابیس لیارا خاموش است و هیچ سرویس بیرونی دیگری در میان نیست.

## دسترسی و اتصال

- تنها متغیر لازم: `DATABASE_URL` (فقط سمت سرور؛ هرگز به مرورگر نمی‌رسد). استخر اتصال با `DATABASE_POOL_MAX` تنظیم می‌شود.
- اتصال از `lib/db.ts` با `postgres.js` و استخر singleton روی `globalThis` ساخته می‌شود؛ در نبود `DATABASE_URL` اتصال `null` می‌ماند و همهٔ خواندن‌ها به دادهٔ پیش‌فرض فایل می‌خورند (سایت بدون دیتابیس هم بالا می‌آید، مثل CI).
- نشانی اتصال، **Session pooler** است چون اتصال Direct در پلن رایگان فقط IPv6 است: `postgresql://migrator.<project-ref>:<password>@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require` (میزبان pooler را از گفت‌وگوی Connect در داشبورد Supabase بردارید؛ شمارهٔ `aws-N` قابل حدس نیست). نقش `migrator` مالک نشست و `bypassrls` است تا RLS جلوی خواندن‌های سرور را نگیرد.
- `postgres.js` پارامتر `sslmode` نشانی را می‌خواند و TLS را روشن می‌کند؛ بدون آن اتصال به pooler برقرار نمی‌شود.
- کوئری‌بیلدر زنجیره‌ای (`.from().select().eq().not().order()`) همان API قدیمی است که روی SQL پارامتری نشسته؛ نام ستون/جدول با الگوی شناسه اعتبارسنجی می‌شود و هیچ رشته‌ای بدون پارامتر به سرور نمی‌رود.

## مهاجرت‌ها

- فایل‌ها در `supabase/migrations/` به ترتیب عددی اعمال می‌شوند و هر فایل اجراشده در جدول `schema_migrations` ردیابی می‌شود؛ اجرا از workflow «DB migrate» در گیت‌هاب (با secret فقط-نام‌دار) یا `bash deploy/db/apply-migrations.sh` به‌صورت دستی.
- شماره‌های تکراری (دو ۰۰۲۱/۰۰۲۲/۰۰۲۷/۰۰۳۲/۰۰۳۶) عمداً عوض نشده‌اند: ردیابی با نام فایل است و تغییر نام باعث اجرای دوباره می‌شد. مهاجرت‌های تازه باید شمارهٔ یکتا بگیرند.
- دو migration مربوط به باکت‌های Supabase برای Postgres ساده پچ شده‌اند؛ باکت‌ها جایشان دیسک متصل (`UPLOAD_DIR`) است.

## نقشهٔ جدول‌ها (خلاصه)

- **فروشگاه:** `categories`, `products`, `product_images`, `product_variants`, `favorites`, `product_reviews`, `product_wait_requests`.
- **سفارش:** `orders`, `order_items`, `order_status_history`, `order_number_counters`, `customer_cart_items`, `delivery_zones`, `delivery_slot_capacities`, `delivery_blackouts`, `delivery_persons`.
- **مشتری و وفاداری:** `customers`, `customer_addresses`, `otp_codes`, `sessions`, `customer_points_ledger`, `customer_wallet_transactions`, `customer_referrals`.
- **اشتراک نان (هفتگی و ماهانه):** `bread_subscriptions`, `bread_subscription_items`, `bread_subscription_drafts`.
- **تخفیف:** `discount_codes`, `discount_usage` (انواع درصد، مبلغ ثابت، ارسال رایگان، خرید N هدیه M، پلکان تعدادی، خوش‌آمد اولین سفارش؛ با اعمال خودکار و ترکیب‌پذیری).
- **عمده‌فروشی B2B:** `b2b_buyers`, `b2b_orders`, `b2b_order_items`, `b2b_requests`, `b2b_weekly_orders` + `items/days/drafts`, `b2b_delivery_window_reservations`, `wholesale_customer_terms`.
- **بهره‌برداری روزانه:** `daily_cash_closes` (صندوق روز)، `bread_waste_entries` (ضایعات)، `flour_deliveries` (دفتر آرد)، `bread_quality_checks` (کیفیت روزانه).
- **محتوا:** `blog_posts`, `static_pages`, `faqs`, `testimonials`, `settings`.
- **پنل:** `admin_users`, `admin_permission_presets`, `audit_log`, `notifications`.
- **ارتباطات:** `sms_log`, `sms_inbox`, `sms_optouts`, `push_subscriptions`.

## اتمیک‌بودن و قواعد رقابتی

منطق‌های حساس همه سمت سرور و در یک تراکنش اجرا می‌شوند و UI هرگز آن‌ها را تکرار نمی‌کند:

- موجودی روز محصولات و ظرفیت بازه‌های تحویل هنگام ثبت سفارش، تغییر زمان تحویل و سفارش عمده به‌صورت اتمیک رزرو و بررسی می‌شوند.
- کیف پول، امتیاز و پاداش معرفی در دفاتر تراکنش با محاسبهٔ سرور ثبت می‌شوند؛ سطح وفاداری (نقره/طلایی) از جمع خرج پرداخت‌شده محاسبه می‌شود.
- سقف اعتبار و مهلت پرداخت خریدار عمده در تسویهٔ B2B روی سرور بررسی می‌شود.
- اعتبار و مصرف کدهای تخفیف در `discount_usage` ثبت می‌شود و سقف‌های مصرف عمومی و فردی همان‌جا کنترل می‌شوند.

## انتقال از لیارا (انجام‌شده)

- هر ۵۹ فایل `supabase/migrations/` روی پروژهٔ Supabase اعمال شد و دادهٔ همهٔ ۵۷ جدول از دیتابیس لیارا منتقل و شمارش‌ها یک‌به‌یک برابر شدند؛ سپس `DATABASE_URL` اپ به Supabase تغییر کرد و دیتابیس لیارا خاموش شد.
- برای انتقال دوباره از لیارا (مثلاً اگر داده‌ای جا مانده باشد) اسکریپت `deploy/db/copy-to-supabase.sh` و workflow «Supabase restore» آماده‌اند: حالت `report` فقط شمارش جدول‌ها را در دو طرف مقایسه می‌کند و حالت `copy` اسکیمای `public` مقصد را از نو می‌سازد، dump کامل منبع را بازیابی می‌کند و در پایان شمارش‌ها را دوباره بررسی می‌کند. این workflow به secretهای `LIARA_DATABASE_URL` و `SUPABASE_DB_URL` نیاز دارد.
- اگر روزی دیتابیس Supabase عوض شد، یادتان باشد پس از اعمال migrationها نقش اتصال باید `bypassrls` و دسترسی کامل روی جدول‌های `public` داشته باشد، وگرنه RLS بیشتر جدول‌ها را خالی نشان می‌دهد.

## پشتیبان و بازیابی

- هر شب pg_dump کامل گرفته و فشرده در `BACKUP_DIR` نگه‌داری می‌شود (۳۰ روز). روش اجرا و بازیابی در [BACKUP-RESTORE.md](BACKUP-RESTORE.md) و [DEPLOYMENT.md](DEPLOYMENT.md) آمده است و تست دورهٔ بازیابی (`scripts/restore-test.mjs`) در CI چک سینتکس می‌شود.
- تاریخ‌ها برای روز کاری تهران (`Asia/Tehran`) محاسبه می‌شوند؛ مبالغ `bigint` تومان‌اند و در پاسخ JSON عدد می‌شوند.
