# معماری نان تارت

مرجع کوتاه ساختار اپ یکپارچهٔ nantart.ir (مخزن Tart Bread Shop). جزئیات عملیاتی در [DEPLOYMENT.md](DEPLOYMENT.md) و قواعد ماژول در [modules/README.md](modules/README.md).

## ماژول‌ها و قاعدهٔ وابستگی

```
shop    →  shared
content →  shared
shared  →  (هیچ)
```

- **`modules/shop`** — فروشگاه: محصولات، قیمت، سبد، پرداخت، جست‌وجو، دسته‌بندی، سفارش و اشتراک. هرگز از Content نمی‌خواند.
- **`modules/content`** — درباره ما، وبلاگ، تماس، پرسش‌های متداول، مجوزها.
- **`modules/shared`** — توکن‌های طراحی (CSS + JSON + سند نگاشت Compose)، هدر/فوتر/نوار پایین پوستهٔ موبایل، تقویم جلالی، اعداد و پول فارسی، سئو.

مالکیت فایل‌های `lib/` در README هر ماژول ثبت است؛ کد تازه باید در پوشهٔ ماژول خودش بنشیند و فقط از `index.ts` همان ماژول بیرون داده شود.

## لایه‌های اصلی

| لایه | مسیر | نقش |
|---|---|---|
| صفحه‌های فروشگاه | `app/(store)/` | سرور-رندر؛ خواندن داده با همان الگوی کوئری زنجیره‌ای |
| پنل مدیریت | `app/(admin)/admin/` | دسترسی با `requireAdmin` + `hasAdminPermission`؛ noindex |
| پنل نانوایی | `app/bakery/` | نشست محدود به همان نانوایی |
| API | `app/api/` | همهٔ نوشتن‌ها؛ اعتبارسنجی Zod، محدودیت نرخ، کنترل مبدأ در middleware |
| لایهٔ داده | `lib/db.ts` + `lib/db-client.ts` | postgres.js روی Postgres لیارا با پوشش کوئری‌بیلدر هم‌قالب سوابق |
| هویت | `lib/auth/` | سشن کوکی httpOnly، OTP مشتری، رمز/قفل مدیر، `lib/auth/permissions.ts` |

## داده و اتمیک‌بودن

- مهاجرت‌ها در `supabase/migrations/` به ترتیب عددی اعمال و در `schema_migrations` ردیابی می‌شوند (توسط workflow `db-migrate` یا `deploy/db/apply-migrations.sh`).
- همهٔ منطق‌های رقابتی (موجودی روز، ظرفیت بازهٔ تحویل، سقف اعتبار عمده، کیف پول، امتیاز، تخفیف) در توابع SQL/تراکنش واحد روی سرور اجرا می‌شوند؛ UI هرگز این قواعد را تکرار نمی‌کند.
- تصاویر و رسیدها روی دیسک متصل (`UPLOAD_DIR`)؛ پشتیبان‌های pg_dump شبانه در `BACKUP_DIR` با نگه‌داری ۳۰ روزه و تست بازیابی دوره‌ای.

## زیرساخت و انتشار

- Docker (node:20-slim + nginx + supervisor) روی اپ Liara؛ دیپلوی خودکار با هر push به `main` از گیت‌هاب.
- مهلت build لیارا ۱۵ دقیقه است؛ `package-lock.json` توسط workflow `lockfile.yml` تولید می‌شود تا install قطعی و قابل‌کش بماند.
- CI در `.github/workflows/build.yml`: تست‌های واحد Vitest (مانع)، typecheck با صفر خطا (مانع)، lint با صفر خطا و هشدار (مانع)، E2E گام‌به‌گام Playwright روی build production و docker build.

## لایه‌های تضمین کیفیت

- `npx tsc --noEmit` مانع CI است؛ `next.config.mjs` خطاهای تایپ/لینت را از مسیر build دیپلوی کنار می‌گذارد تا فقط این گیت جواب بدهد.
- Vitest برای واحد (money، tehran، wholesale، delivery-slots) و Playwright برای E2E (دودِ صفحه‌های اصلی) هر دو مانع‌اند.
