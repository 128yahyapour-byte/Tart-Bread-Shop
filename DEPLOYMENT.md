# راهنمای استقرار نان تارت

این راهنما برای اجرای برنامهٔ Next.js در یک VPS لینوکسی با Docker، Nginx و TLS رایگان Certbot است. برنامه روی پورت داخلی ۸۰۸۰ اجرا می‌شود؛ پورت آن را مستقیماً روی اینترنت باز نکنید.

## پیش‌نیازها

- Ubuntu 22.04/24.04 یا توزیع لینوکسی پشتیبانی‌شده، دامنه و دسترسی SSH
- Docker Engine و Docker Compose plugin
- Nginx و Certbot با افزونهٔ Nginx
- پروژهٔ Supabase آماده؛ کلید `service_role` فقط روی سرور

## پیکربندی و پایگاه‌داده

1. یک نسخهٔ پشتیبان از پایگاه‌داده بگیرید.
2. در Supabase SQL Editor فایل‌های `supabase/migrations/0001_init.sql` تا `0007_reports_indexes.sql` را به ترتیب اجرا کنید؛ سپس `supabase/seed.sql` را اجرا کنید. migrationها را روی تولید به‌صورت جداگانه و با پشتیبان تازه اعمال کنید.
3. `.env.example` را مبنا بگیرید و فایل محیطی خارج از مخزن، مانند `/etc/tart-bread.env`، بسازید. مجوز فایل را `chmod 600 /etc/tart-bread.env` قرار دهید. مقدار واقعی هیچ کلیدی را در Git، چت یا image داکر ننویسید.
4. دست‌کم این متغیرها را روی سرور تنظیم کنید:

```dotenv
NEXT_PUBLIC_SITE_URL=https://نان‌تارت-دامنه-شما
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
ZARINPAL_MERCHANT_ID=...
KAVENEGAR_API_KEY=...
RESEND_API_KEY=
RESEND_FROM_EMAIL=orders@example.com
ALLOW_DEV_OTP=0
```

`RESEND_API_KEY` و `RESEND_FROM_EMAIL` اختیاری‌اند. `ZARINPAL_MERCHANT_ID` و `KAVENEGAR_API_KEY` را فقط پس از ساخت حساب پذیرنده/پیامک وارد کنید. IP خروجی VPS باید در پنل زرین‌پال مجاز باشد. شمارهٔ واتساپ را از تنظیم `social.whatsapp` در پنل مدیریت ثبت کنید؛ شمارهٔ ثابت برای `wa.me` معتبر نیست.

## ایجاد نخستین حساب مدیر

فایل seed عمداً هیچ حساب یا رمز پیش‌فرضی نمی‌سازد. پس از اجرای migrationها و seed و تنظیم `/etc/tart-bread.env`، از ریشهٔ سورس اجرا کنید:

```sh
TART_BREAD_ENV_FILE=/etc/tart-bread.env node scripts/bootstrap-admin.mjs
```

اسکریپت فقط زمانی حساب مدیر ارشد می‌سازد که هنوز هیچ حساب مدیریتی در پایگاه‌داده نباشد؛ یک رمز تصادفی قوی را فقط یک‌بار نمایش می‌دهد و تغییر آن در نخستین ورود اجباری است. خروجی را در محل امن نگه دارید و از ثبت آن در log یا چت خودداری کنید. اگر حساب مدیریتی از قبل وجود دارد، ساخت حساب‌های بعدی باید از مسیر مدیریت امن پایگاه‌داده انجام شود؛ اسکریپت را برای بازیابی یا افزودن حساب اجرا نکنید.

## اجرای Docker

فایل `deploy/docker-compose.yml` از Dockerfile ریشه استفاده می‌کند و سرویس را فقط روی loopback میزبان در `127.0.0.1:8080` منتشر می‌کند. روی سرور:

```sh
sudo install -d -m 0750 /opt/tart-bread
# سورس مخزن را در /opt/tart-bread قرار دهید.
sudo install -m 0600 /path/to/tart-bread.env /etc/tart-bread.env
cd /opt/tart-bread
docker compose -f deploy/docker-compose.yml up -d --build
docker compose -f deploy/docker-compose.yml logs -f web
```

پس از روشن‌شدن، `curl -fsS http://127.0.0.1:8080/api/health` باید پاسخ سلامت بدهد. health check اتصال Supabase را نیز گزارش می‌کند.

## Nginx و TLS

1. DNS دامنه را به IP VPS وصل کنید؛ فقط درگاه‌های SSH، HTTP و HTTPS را در firewall باز بگذارید.
2. نمونهٔ `deploy/nginx.conf.example` را با دامنهٔ خود تنظیم و در `/etc/nginx/sites-available/tart-bread` نصب کنید. در پراکسی، `Host`, `X-Real-IP`, `X-Forwarded-For` و `X-Forwarded-Proto` را مطابق نمونه تنظیم کنید؛ Nginx باید مقدار IP ورودی را بازنویسی کند، نه اینکه ورودی دلخواه مرورگر را به‌عنوان IP معتبر بپذیرد.
3. پیکربندی را فعال کنید و Certbot را اجرا کنید:

```sh
sudo ln -s /etc/nginx/sites-available/tart-bread /etc/nginx/sites-enabled/tart-bread
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d example.com -d www.example.com
sudo certbot renew --dry-run
```

4. سپس `NEXT_PUBLIC_SITE_URL` را در فایل محیطی با آدرس اصلی HTTPS هماهنگ و کانتینر را دوباره build کنید. این مقدار در نشانی‌های callback و پیوندها استفاده می‌شود.

## به‌روزرسانی و بازگشت

پیش از هر به‌روزرسانی، از دیتابیس پشتیبان بگیرید. سورس جدید را به سرور منتقل کنید و سپس:

```sh
cd /opt/tart-bread
docker compose -f deploy/docker-compose.yml up -d --build
curl -fsS https://example.com/api/health
```

هر migration جدید را قبل از نسخه‌ای که به آن نیاز دارد، با پشتیبان تازه اعمال کنید. برای بازگشت به نسخهٔ قبلی، image یا سورس نسخهٔ قبلی را دوباره build کنید؛ بازگرداندن دیتابیس جداگانه و فقط پس از بررسی اثر آن انجام شود. `restart: unless-stopped` پس از reboot کانتینر را بالا می‌آورد، اما جایگزین پایش سرویس و پشتیبان خارج از VPS نیست.

## پشتیبان روزانهٔ PostgreSQL

`deploy/backup.sh` یک dump با قالب سفارشی `pg_dump` می‌سازد و فایل‌های قدیمی‌تر از ۱۴ روز را پاک می‌کند. نسخهٔ سازگار `postgresql-client` را روی سرور نصب و فایل `/etc/tart-bread-backup.env` را با اطلاعات اتصال Supabase بسازید؛ این فایل باید فقط برای root قابل‌خواندن باشد:

```dotenv
PGHOST=db.PROJECT.supabase.co
PGPORT=5432
PGDATABASE=postgres
PGUSER=postgres
PGPASSWORD=...
PGSSLMODE=require
BACKUP_DIR=/var/backups/tart-bread
BACKUP_RETENTION_DAYS=14
```

```sh
sudo chmod 600 /etc/tart-bread-backup.env
sudo chmod 700 /opt/tart-bread/deploy/backup.sh
sudo /opt/tart-bread/deploy/backup.sh
sudo crontab -e
```

این خط را برای اجرای هر شب ساعت ۰۲:۱۵ به crontab اضافه کنید:

```cron
15 2 * * * /opt/tart-bread/deploy/backup.sh >> /var/log/tart-bread-backup.log 2>&1
```

خروجی dump محرمانه است؛ فضای دیسک و گزارش cron را مرتب کنترل کنید و نسخه‌ای رمزگذاری‌شده را به فضای پشتیبان جدا از VPS انتقال دهید. بازیابی را ابتدا روی پایگاه‌دادهٔ آزمایشی با `pg_restore` تمرین کنید؛ بازیابی روی تولید داده‌های جدید را جایگزین می‌کند.

## کنترل‌های پس از استقرار

- `https://example.com/api/health` پاسخ می‌دهد و `database` برابر `ok` است.
- صفحهٔ ورود مدیر، سفارش آزمایشی، callback درگاه sandbox، ارسال پیامک و ایمیل با حساب‌های آزمایشی بررسی شده‌اند.
- گواهی TLS تمدید خودکار دارد؛ پورت ۸۰۸۰ از بیرون قابل دسترسی نیست.
- پشتیبان روزانه ساخته و بازیابی آزمایشی انجام شده است.
- گزارش Lighthouse را روی دامنهٔ نهایی، موبایل و دسکتاپ اجرا کنید. هدف پروژه LCP کمتر از ۲٫۵ ثانیه، CLS کمتر از ۰٫۰۵ و INP کمتر از ۲۰۰ میلی‌ثانیه است؛ این هدف بدون اندازه‌گیری میدانی تضمین‌شده نیست.
