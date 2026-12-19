# نگاشت توکن‌های طراحی به Compose (Material 3)

توکن‌ها منبع واحد حقیقت هستند: `modules/shared/tokens.css` (CSS Variables) و
`modules/shared/tokens.json` (نسخهٔ ماشینی). دارک‌مود پیش‌فرض است و حالت روشن
گزینه‌ای؛ رنگ‌ها همیشه از نقش‌های معنایی خوانده می‌شوند تا بعداً با
`dynamicLightColorScheme`/`dynamicDarkColorScheme` جایگزین شوند.

## ColorScheme

| توکن (JSON) | Compose |
| --- | --- |
| `background` / `onSurface` | `background` / `onBackground` |
| `surface` | `surface` |
| `surfaceVariant` / `onSurfaceVariant` | `surfaceVariant` / `onSurfaceVariant` |
| `primary` / `onPrimary` | `primary` / `onPrimary` |
| `primaryContainer` / `onPrimaryContainer` | `primaryContainer` / `onPrimaryContainer` |
| `secondary` / `onSecondary` | `secondary` / `onSecondary` |
| `secondaryContainer` / `onSecondaryContainer` | `secondaryContainer` / `onSecondaryContainer` |
| `error` / `onError` | `error` / `onError` |
| `outline` / `outlineVariant` | `outline` / `outlineVariant` |
| `success*` (افزودهٔ پروژه) | رنگ‌های سفارشی `successScheme` |
| `scrim` | `scrim` |

تم پیش‌فرض: `darkColorScheme(...)` با مقادیر `themes.dark` (بدون پیوستگی به
سیستم‌عامل)؛ حالت روشن با `lightColorScheme(...)` از `themes.light` به‌عنوان
گزینه. هر دو از `tokens.json` تولید می‌شوند.

## Shape

| توکن | Compose |
| --- | --- |
| `radius.sm` (8dp) | `MaterialTheme.shapes.small` |
| `radius.md` (12dp) | `MaterialTheme.shapes.medium` |
| `radius.lg` (16dp) | `MaterialTheme.shapes.large` |
| `radius.xl` (24dp) | `MaterialTheme.shapes.extraLarge` |
| `radius.full` | `CircleShape` یا `RoundedCornerShape(50)` |

## Typography

خانواده‌ها: Display = `Space Grotesk` (متغیر، ۳۰۰–۷۰۰) برای عناوین و قیمت‌ها؛
Neutral = `Vazirmatn` برای متن فارسی و اعداد (اعداد فارسی با ارقام خود فونت و
`fontFeatureSettings` جدول‌بندی‌شده).

| توکن | Compose |
| --- | --- |
| `typography.scale.displayLarge` | `displayLarge` |
| `displayMedium` / `displaySmall` | `displayMedium` / `displaySmall` |
| `headlineLarge/Medium/Small` | `headlineLarge/Medium/Small` |
| `titleLarge/Medium/Small` | `titleLarge/Medium/Small` |
| `bodyLarge/Medium/Small` | `bodyLarge/Medium/Small` |
| `labelLarge/Medium/Small` | `labelLarge/Medium/Small` |

تاریخ جلالی و اعداد فارسی در وب: `modules/shared` (exportهای `formatJalali` و
`faNumber`) — در اندروید همین منطق با `java.time` + تقویم جلالی پیاده می‌شود.

## NavigationBar

| توکن / قاعده | Compose |
| --- | --- |
| `mobileShell.navigationBarHeight` (64dp) | ارتفاع `NavigationBar` |
| `navigationBarBg` | `containerColor` نوار |
| `onSurface` / `onSurfaceVariant` | رنگ آیتم فعال / غیرفعال |
| `secondaryContainer` + `onSecondaryContainer` | قرص نشانگر `NavigationBarItem` (شکل: `radius.full`) |
| `mobileShell.navigationBarMaxItems` = 5 | حداکثر ۵ آیتم آیکن + برچسب |
| `safeBottom` | `WindowInsets.navigationBars` |

هدر موبایل (بلور + shrinking): در Compose با `TopAppBar` با رنگ
`headerBg` (آلفا) و ارتفاعِ متغیر `headerHeight` ↔ `headerHeightCompact` پس از
آستانهٔ اسکرول.
