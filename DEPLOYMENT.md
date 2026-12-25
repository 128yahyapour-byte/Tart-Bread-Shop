# راهنمای استقرار نان تارت

> **وضعیت فعلی (دی ۱۴۰۵):** سایت روی **گردو** اجرا می‌شود، نه لیارا. سرویس `tart-bread-shop` در [پنل گردو](https://panel.gerdoo.cloud) با اتصال گیت‌هاب به همین مخزن (شاخهٔ `main`) ساخته شده و هر push به `main` به‌صورت خودکار روی گردو منتشر می‌شود. دامنه‌ها: `nantart.ir` و `www.nantart.ir` (DNS در Cloudflare، رکورد CNAME به `tart-bread-shop.gerdoo.app`، DNS-only) و آدرس پیش‌فرض `tart-bread-shop.gerdoo.app`. پایگاه‌داده روی Supabase است (به [DATABASE.md](DATABASE.md) نگاه کنید). اپ و دیتابیس لیارا (اپ `128128` و `tart-db`) خاموش‌اند و دیگر مقصد استقرار نیستند. دیسک `/data` روی گردو جدا اضافه شده و `UPLOAD_DIR=/data/media` و `BACKUP_DIR=/data/backups` همان‌جا هستند.

این راهنمای پایین برای اجرای برنامه روی یک VPS لینوکسی با Docker، Nginx و TLS رایگان Certbot است (جایگزین مستقل). برنامه روی پورت داخلی ۸۰۸۰ اجرا می‌شود؛ پورت آن را مستقیماً روی اینترنت باز نکنید.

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
FARAPAYAMAK_USERNAME=...
FARAPAYAMAK_PASSWORD=...
FARAPAYAMAK_SENDER=5000xxxxx
RESEND_API_KEY=
RESEND_FROM_EMAIL=orders@example.com
ALLOW_DEV_OTP=0
```

`RESEND_API_KEY` و `RESEND_FROM_EMAIL` اختیاری‌اند. `ZARINPAL_MERCHANT_ID` و مشخصات فراپیامک را فقط پس از ساخت حساب پذیرنده/پیامک وارد کنید. IP خروجی VPS باید در پنل زرین‌پال مجاز باشد. شمارهٔ واتساپ را از تنظیم `social.whatsapp` در پنل مدیریت ثبت کنید؛ شمارهٔ ثابت برای `wa.me` معتبر نیست.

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

## پشتیبان روزانهٔ PostgreSQL روی لیارا

روی اپ لیارا (۱۲۸۱۲۸)، زمان‌بند داخل خود کانتینر هر شب ساعت `BACKUP_TIME` (پیش‌فرض ۰۲:۱۵ به وقت تهران) یک `pg_dump` کامل می‌گیرد، آن را gzip می‌کند و روی دیسک `tart-media` در پوشهٔ `/data/backups` می‌گذارد؛ نسخه‌های قدیمی‌تر از ۳۰ روز (`BACKUP_RETENTION_DAYS`) پاک می‌شوند. `pg_dump` و `psql` نسخهٔ ۱۸ در تصویر Docker نصب‌اند و رمز اتصال فقط از `DATABASE_URL` می‌آید. هر ۷ روز (`RESTORE_TEST_EVERY_DAYS`) هم تازه‌ترین پشتیبان روی پایگاه‌دادهٔ موقت `tart_restore_test` بازیابی و بررسی می‌شود. هیچ سرویس پشتیبان بیرونی در کار نیست؛ گزارش‌ها در Logs اپ با پیشوند `[backup]` دیده می‌شوند و بازیابی دستی با `node scripts/restore.mjs <فایل>` انجام می‌شود.

خروجی dump محرمانه است؛ فضای دیسک و گزارش‌ها را مرتب کنترل کنید. بازیابی روی تولید داده‌های همان جدول‌ها را با پشتیبان جایگزین می‌کند؛ پس ابتدا پشتیبان تازه بگیرید و بعد بازیابی کنید. دستورها، متغیرها و runbook کامل بازیابی در [راهنمای پشتیبان‌گیری و بازیابی](BACKUP-RESTORE.md) آمده است.

برای استقرار روی VPS شخصی با cron هم همان `deploy/backup.sh` (قالب custom و ۱۴ روز) در دسترس است؛ روی اپ لیارا زمان‌بند داخلی جای آن را می‌گیرد.

## جایگزین لیارا: ماشین مجازی رایگان + استقرار خودکار

پایگاه‌داده از لیارا به Supabase منتقل شده (`DATABASE_URL` همان رشتهٔ Session pooler است؛ جزئیات در [DATABASE.md](DATABASE.md)). برای اجرای خود اپ بدون لیارا، هر سرور لینوکسی با Docker کافی است — ارزان‌ترین گزینهٔ همیشه‌رایگان Oracle Cloud (Ampere A1) است که با همان `Dockerfile` پلتفرم (nginx + فروشگاه + سایت‌های استاتیک + دیسک `/data`) کار می‌کند.

آماده‌سازی یک‌بارهٔ سرور:

```sh
sudo install -d -m 0750 /opt/tart-bread && cd /opt/tart-bread
git clone https://github.com/128yahyapour-byte/Tart-Bread-Shop.git .
sudo install -m 0600 /path/to/tart-bread.env /etc/tart-bread.env   # از .env.example؛ شامل PLATFORM_NGINX=1
docker compose -f deploy/docker-compose.yml up -d --build
```

سپس Nginx و Certbot میزبان طبق بخش‌های بالا روی `127.0.0.1:8080` تنظیم می‌شوند و دامنه‌ها به IP سرور اشاره می‌کنند. از این پس workflow «Deploy VPS» با هر push به `main` روی سرور `git pull` می‌زند، تصویر را بازمی‌سازد و `/api/health` را تا سی ثانیه بررسی می‌کند. سه secret لازم است: `VM_HOST`، `VM_USER` و `VM_SSH_KEY` (اختیاری: `VM_PORT`، `VM_APP_DIR`).

پشتیبان شبانه روی سرور همان `BACKUP_DIR` روی دیسک است؛ برای سرور شخصی می‌توانید `deploy/backup.sh` را در cron بگذارید.

## کنترل‌های پس از استقرار

- `https://example.com/api/health` پاسخ می‌دهد و `database` برابر `ok` است.
- صفحهٔ ورود مدیر، سفارش آزمایشی، callback درگاه sandbox، ارسال پیامک و ایمیل با حساب‌های آزمایشی بررسی شده‌اند.
- گواهی TLS تمدید خودکار دارد؛ پورت ۸۰۸۰ از بیرون قابل دسترسی نیست.
- پشتیبان روزانه ساخته و بازیابی آزمایشی انجام شده است.
- گزارش Lighthouse را روی دامنهٔ نهایی، موبایل و دسکتاپ اجرا کنید. هدف پروژه LCP کمتر از ۲٫۵ ثانیه، CLS کمتر از ۰٫۰۵ و INP کمتر از ۲۰۰ میلی‌ثانیه است؛ این هدف بدون اندازه‌گیری میدانی تضمین‌شده نیست.
