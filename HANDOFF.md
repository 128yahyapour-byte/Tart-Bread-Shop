# وضعیت فعلی زیرساخت (برای گفتگوهای دیگر همین پروژه)

آخرین به‌روزرسانی: ۵ دی ۱۴۰۵. اگر در گفتگوی دیگری گفته شده «روی لیارا هستیم»، آن حرف قدیمی است؛ وضعیت درست همین صفحه است.

## میزبانی فروشگاه (نان‌تارت)

- فروشگاه Next.js روی **گردو** اجرا می‌شود: سرویس `tart-bread-shop` در پنل گردو، متصل به همین مخزن گیت‌هاب (شاخهٔ `main`). هر push به `main` خودکار روی گردو منتشر می‌شود؛ دیگر چیزی روی لیارا منتشر نمی‌شود.
- آدرس‌ها: `https://nantart.ir` و `https://www.nantart.ir` (فعلاً www آدرس اصلی است و ریشه به آن ریدایرکت می‌شود) و آدرس پیش‌فرض `https://tart-bread-shop.gerdoo.app`.
- پلن سرویس: «برای تفریح» (۰٫۱۳ هستهٔ پردازنده)، دیسک `/data` جدا اضافه شده (۱۲ هزار تومان به ازای هر گیگابایت در ماه). `NEXT_PUBLIC_SITE_URL=https://nantart.ir` است.
- IP خروجی برای سفیدکردن در پنل زرین‌پال و سرویس‌های دیگر: `87.107.8.150`.
- متغیرها از لیارا کپی شده‌اند: `DATABASE_URL`، `UPLOAD_DIR=/data/media`، `BACKUP_DIR=/data/backups`، `ALLOW_DEV_OTP=0`، مشخصات فراپیامک و کلیدهای VAPID. `PLATFORM_NGINX` روی گردو تنظیم **نشده** تا اپ مستقیم روی پورت ۳۰۰۰ و بدون nginx اجرا شود.

## پایگاه‌داده

- روی **Supabase** (پروژهٔ `theezqjgbssklisuqzoy`، پلن رایگان). اتصال از طریق Session pooler با نقش `migrator` و `sslmode=require`؛ جزئیات و دامنه‌ها در [DATABASE.md](DATABASE.md).
- همهٔ migrationهای `supabase/migrations/` اعمال شده و دادهٔ ۵۷ جدول از لیارا منتقل شده است (شمارش‌ها برابر شد).
- دیتابیس `tart-db` روی لیارا **خاموش** است.

## لیارا

- اپ `128128` (فروشگاه + پلتفرم nginx) خاموش است (scale 0) و دیگر هیچ دامنه‌ای به آن وصل نیست. دیسک `tart-media` و دیتابیس `tart-db` هم خاموش‌اند. اگر روزی لازم شد، در پنل لیارا روشنشان کنید.
- دیگر برای نانتارت نه `liara.json` به‌روزرسانی لازم است و نه دیپلوی لیارایی.

## دامنه‌های استاتیک خانواده (همه روی GitHub Pages)

| دامنه | میزبان | مخزن |
|---|---|---|
| `hajmahmood.ir` و `www` | GitHub Pages (منبع GitHub Actions، Enforce HTTPS) | `hajmahmood` (عمومی) |
| `nahal.128y.ir` | GitHub Pages (منبع GitHub Actions، Enforce HTTPS) | `Dr-Nahal-Yahyapour-Child-Psychology-Website` |
| `vakilkhalili.ir` و `www` | GitHub Pages | `vakil-khalili-site` |
| `halehkhalili.ir` | ریدایرکت به `vakilkhalili.ir` | `halehkhalili-redirect` |
| `128y.ir` و `www` | GitHub Pages | `128y` |

- `drnahaly.ir` دیگر در .ir وجود ندارد (NXDOMAIN)؛ سایت دکتر نهال روی `nahal.128y.ir` است و canonical/sitemap همه به همین دامنه به‌روز شده‌اند.
- همهٔ این زون‌ها در Cloudflare هستند؛ رکوردهای `hajmahmood.ir`، `www.hajmahmood.ir` و `nahal.128y.ir` به `128yahyapour-byte.github.io` (DNS-only) اشاره می‌کنند.
- `tayebbakery.ir` و `tayeeb.ir` در Cloudflare به IPهای GitHub Pages اشاره دارند اما مخزن و محتوایی برایشان نیست (و رکورد `www`شان غلط تایپ شده)؛ دست‌نخورده‌اند.

## چه چیزهایی در گفتگوهای قدیمی اشتباه شده‌اند

- «سرویس روی لیارا است» / «لاگ‌های لیارا را ببین» ← حالا لاگ‌ها در پنل گردو → سرویس → لاگ‌هاست.
- «دیتابیس tart-db» یا «migrate روی LIARA_DATABASE_URL» ← پایگاه‌داده Supabase است.
- «دامنه‌ها در DNS لیارا هستند» ← همه در Cloudflare و مقصدشان GitHub Pages یا گردو است.
- موجودی و هزینهٔ لیارا دیگر برای نانتارت بالا نمی‌رود؛ هزینهٔ گردو از اعتبار/کیف پول گردو کسر می‌شود.
