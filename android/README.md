# اپ اندروید نان تارت (Kotlin + Jetpack Compose)

نسخهٔ اندروید فروشگاه نان تارت؛ یک اپ بومی سبک که فروشگاه `https://nantart.ir` را
داخل WebView نشان می‌دهد و دور آن پوستهٔ بومی Material 3 دارد: اسپلش، نوار ناوبری
پایین، صفحهٔ آفلاین، آپلود فایل (رسید پرداخت) و دانلود.

## چرا پوستهٔ بومی دور فروشگاه وب؟

همهٔ صفحه‌ها، سبد خرید، ورود با کد پیامکی، درگاه زرین‌پال و پیگیری زندهٔ سفارش
روی خود سایت هستند؛ پس اپ هیچ منطق تجاری جداگانه‌ای ندارد و با هر انتشار سایت
هم‌زمان به‌روز می‌شود. در عوض چیزهایی که تجربهٔ موبایل را «اپ» می‌کنند بومی‌اند:

- **نوار ناوبری پایین Compose** با همان پنج مقصد نوار سریع خود سایت (فروشگاه،
  محصولات، سبد خرید، حساب من، اطلاعات) طبق `modules/shared/tokens.json` و
  `modules/shared/COMPOSE-MAPPING.md`؛ نوار پایین خود سایت با تزریق استایل پنهان
  می‌شود تا دو نوار روی هم نیفتد.
- **طرح رنگ و تایپوگرافی** از `tokens.json` (روشن و تیره، هم‌گام با سیستم‌عامل) و
  آیکن‌های ناوبری هم‌راستا با آیکن‌های SVG خود سایت.
- **اسپلش و صفحهٔ آفلاین بومی** با نشان گندم برند (از `public/favicon.svg`) و
  دکمهٔ «تلاش دوباره».
- **آپلود فایل** برای رسید پرداخت (`onShowFileChooser`) و **دانلود** فایل‌ها با
  `DownloadManager` و کوکی نشست.
- **پیوندهای `https://nantart.ir`** از پیامک یا مرورگر در خود اپ باز می‌شوند و
  دکمهٔ بازگشت ابتدا تاریخچهٔ وب و سپس خروج از اپ را انجام می‌دهد.
- ورود به درگاه زرین‌پال و صفحات `nantart.ir` داخل اپ می‌ماند؛ پیوندهای بیرونی
  (اینستاگرام، تلگرام، تلفن و…) در برنامهٔ مربوط خودشان باز می‌شوند.

## گرفتن APK از GitHub Actions

1. در GitHub به تب **Actions** بروید و workflow **Android APK** را باز کنید.
2. تازه‌ترین اجرای موفق را باز کنید و از بخش **Artifacts** فایل
   `tart-bread-android-apk` را دانلود کنید.
3. فایل ZIP را باز کنید: `app-release.apk` برای نصب روی گوشی است
   (نسخهٔ `app-debug.apk` هم برای عیب‌یابی همراه آن است).
4. APK را روی گوشی اندروید ۸ به بالا نصب کنید؛ اگر اندروید اجازهٔ نصب از منبع
   ناشناس خواست، اجازه دهید.

> APK ریلیز فعلاً با **کلید دیباگ** امضا می‌شود تا فایل نصب‌شدنی و قابل ارسال
> باشد. برای انتشار در گوگل‌پلی یا مارکت‌ها یک `keystore` اختصاصی بسازید و در
> `android/app/build.gradle.kts` بخش `buildTypes.release` یا با secretهای
> GitHub Actions آن را تنظیم کنید.

## ساخت محلی

نیازمندی‌ها: JDK 17، Android SDK با Platform 35، و Gradle 8.9 (یا باز کردن پروژه
با Android Studio Ladybug به بعد).

```bash
cd android
gradle assembleRelease   # خروجی: app/build/outputs/apk/release/app-release.apk
gradle assembleDebug     # خروجی: app/build/outputs/apk/debug/app-debug.apk
```

نسخهٔ کتابخانه‌ها در `android/gradle/libs.versions.toml` است (AGP 8.7.3،
Kotlin 2.0.21، Compose BOM 2024.10.01، Material 3).

## ساختار

```
android/app/src/main/
├── AndroidManifest.xml            # اکتیویتی اصلی، اینترنت، پیوندهای https://nantart.ir
├── java/ir/nantart/app/
│   ├── MainActivity.kt            # نقطهٔ ورود و پیوندهای عمیق
│   ├── StoreApp.kt                # پوستهٔ Compose + WebView + ناوبری + آفلاین
│   └── ui/theme/Theme.kt          # ColorScheme/Shapes/Typography از tokens.json
└── res/                           # آیکن تطبیقی، اسپلش، آیکن‌های ناوبری، رشته‌ها
```
