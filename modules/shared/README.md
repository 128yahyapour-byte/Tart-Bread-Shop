# ماژول Shared — مشترک

توکن‌های طراحی، تم و پوستهٔ پایهٔ موبایل؛ همهٔ ماژول Shop و Content فقط از همین
جا می‌خوانند.

## فایل‌ها

- `tokens.css` — لایهٔ توکن‌ها به‌شکل CSS Variables: نقش‌های معنایی Material 3
  (دارک‌مود پیش‌فرض، حالت روشن با `data-theme="light"`)، مقیاس فاصلهٔ ۴ تا ۱۲۸،
  شعاع‌های ۸/۱۲/۱۶/۲۴، سایه‌های نرم، منحنی‌های easing و مدت‌های M3، مقیاس
  تایپوگرافی Display/Headline/Title/Body/Label و ابزار دانهٔ ظریف پس‌زمینه.
- `tokens.json` — همان توکن‌ها به‌شکل ماشینی برای تولید طرح‌بندی در Compose و
  پلتفرم‌های دیگر.
- `theme.ts` / `ThemeInit.tsx` / `ThemeToggle.tsx` — دارک‌مود پیش‌فرض و حالت روشن
  گزینه‌ای با دکمهٔ تغییر تم، بدون پرش پیش از رنگ‌آمیزی.
- `AppHeader.tsx` / `BottomNavBar.tsx` / `AppShell.tsx` — هدر چسبان با بلور و
  shrinking، نوار ناوبری پایین M3 (حداکثر ۵ آیتم آیکن + برچسب) و پوستهٔ کامل.
- `COMPOSE-MAPPING.md` — نگاشت توکن‌ها به ColorScheme/Shape/Typography/NavigationBar.

## قواعد استفاده

- **رنگ فقط از متغیرهای معنایی:** هیچ مؤلفه‌ای مقدار رنگ خام نمی‌نویسد؛ کلاس‌های
  Tailwind معنایی (`bg-surface`، `text-on-surface`، `border-outline` و…) یا
  `var(--m3-*)` مستقیم. با Dynamic Color فقط مقادیر متغیرها عوض می‌شوند.
- **قاعدهٔ ۶۰-۳۰-۱۰:** حدود ۶۰٪ سطح با `background`/`surface`، ۳۰٪ با
  `surface-variant`/containerها و ۱۰٪ با اکسنت `primary`/`secondary`.
- **کنتراست WCAG AA:** جفت‌های توکن برای متن معمولی ≥۴٫۵:۱ و برای متن بزرگ و
  اجزای رابط ≥۳:۱ انتخاب شده‌اند؛ متن بدنه هرگز مستقیم با `primary` نوشته نمی‌شود
  (در حالت روشن برای متن خطا از `on-error-container` و برای موفقیت از
  `on-success-container` استفاده کنید).
- **دو خانوادهٔ فونت حداکثر:** `font-display` (Space Grotesk متغیر) برای عناوین
  و قیمت‌ها و `font-neutral` (Vazirmatn) برای متن؛ اعداد فارسی با `faNumber` و
  `.m3-fa-nums`، تاریخ با `formatJalali` — هر دو از همین ماژول صادر می‌شوند.
