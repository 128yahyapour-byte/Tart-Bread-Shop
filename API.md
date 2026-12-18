# مستند API نان تارت

API با `/api` آغاز می‌شود؛ بدنهٔ JSON و پاسخ‌ها UTF-8 هستند. پاسخ‌های خطا شامل پیام فارسی‌اند. نشست‌های مشتری و مدیر در کوکی‌های `HttpOnly`, `Secure` در تولید و `SameSite=Strict` نگه‌داری می‌شوند. درخواست‌های تغییردهنده باید از همان مبدأ سایت باشند؛ کلید `service_role` هرگز برای مرورگر نیست.

## سلامت

| روش | مسیر | دسترسی | توضیح |
|---|---|---|---|
| GET | `/api/health` | عمومی | سلامت برنامه و اتصال Supabase؛ برای پایش استفاده شود، نه برای دریافت اطلاعات داخلی. |

## مشتری و احراز هویت

| روش | مسیر | دسترسی | توضیح |
|---|---|---|---|
| POST | `/api/auth/otp/request` | عمومی، محدودشده | درخواست کد ورود پیامکی؛ محدودیت شماره و IP اعمال می‌شود. |
| POST | `/api/auth/otp/verify` | عمومی، محدودشده | تأیید کد و ایجاد نشست مشتری. |
| POST | `/api/auth/login-password` | عمومی، محدودشده | ورود با شمارهٔ موبایل و رمز (ورود با ایمیل وجود ندارد). |
| POST | `/api/auth/reset` | عمومی، محدودشده | درخواست کد بازیابی رمز. |
| POST | `/api/auth/reset/confirm` | عمومی، محدودشده | تأیید OTP، تغییر رمز و ابطال نشست‌های قبلی. |
| POST | `/api/auth/logout` | نشست جاری | خروج مشتری یا مدیر با `{ "type": "customer" }` یا `{ "type": "admin" }`. |
| POST | `/api/account/password` | مشتری واردشده | تغییر رمز مشتری. |
| PATCH | `/api/account/profile` | مشتری واردشده | ویرایش اطلاعات حساب. |
| GET/POST | `/api/account/addresses` | مشتری واردشده | خواندن و افزودن نشانی. |
| PATCH/DELETE | `/api/account/addresses/{id}` | مالک نشانی | ویرایش یا حذف نشانی. |

## فروشگاه و سفارش

| روش | مسیر | دسترسی | توضیح |
|---|---|---|---|
| GET/POST | `/api/cart` | عمومی/مشتری | دریافت یا به‌روزرسانی سبد طبق قرارداد endpoint. |
| POST | `/api/discount/validate` | عمومی، محدودشده | اعتبارسنجی تخفیف با قیمت‌های پایگاه‌داده، قواعد ترکیب و تخفیف خودکار. |
| | POST | `/api/cart/quote` | عمومی، محدودشده | پیش‌نمایش سرور سبد: تخفیف خودکار، کد واردشده، کد معرف، امتیاز وفاداری و دلیل فارسی کد قابل‌استفاده. |
| POST | `/api/orders` | عمومی، محدودشده | ثبت سفارش؛ سرور قیمت، تخفیف، محدوده و idempotency را دوباره بررسی می‌کند. |
| POST | `/api/orders/{orderNumber}/track` | عمومی، محدودشده | بدنهٔ `{ "phone": "09…" }`; در صورت تطبیق، مجوز پیگیری کوتاه‌دامنه در کوکی ایجاد می‌شود. |
| POST | `/api/orders/{orderNumber}/payment` | مالک سفارش/نشست مشتری | دریافت یا ادامهٔ پرداخت آنلاین. پاسخ موفق شامل `paymentUrl` است. |
| POST | `/api/orders/{orderNumber}/receipt` | مالک سفارش/نشست مشتری | بارگذاری multipart فیلد `file` برای پرداخت کارت‌به‌کارت؛ JPG، PNG، WebP یا PDF، حداکثر ۵ مگابایت. |
| GET | `/api/payments/zarinpal/callback` | درگاه زرین‌پال | بازگشت `Authority` و `Status`; مبلغ در سرور verify می‌شود و پاسخ مرورگر به صفحهٔ سفارش هدایت می‌شود. |
| POST | `/api/products/{productId}/reviews` | مشتری واردشده | ثبت نظر فقط برای محصول موجود در سفارش تحویل‌شدهٔ همان مشتری. |
| POST | `/api/testimonials` | عمومی، محدودشده | ثبت بازخورد برای بررسی مدیر. |

نمونهٔ حداقلی ثبت سفارش؛ همهٔ شناسه‌ها و تاریخ باید معتبر باشند:

```json
{
  "items": [{ "productId": "UUID", "qty": 2 }],
  "idempotencyKey": "UUID",
  "contact": { "name": "نام مشتری", "phone": "09123456789", "email": "" },
  "delivery": { "method": "pickup", "slot": "صبح (۶ تا ۱۱)", "date": "2025-03-21", "notes": "", "zoneId": "" },
  "paymentMethod": "card_to_card",
  "discountCode": "",
  "termsAccepted": true
}
```

روش پرداخت یکی از `card_to_card`, `cash_on_delivery`, `online` است. پرداخت در محل فقط برای پیک و محدوده‌ای که مدیر فعال کرده پذیرفته می‌شود. شناسهٔ رهگیری سفارش به موبایل ثبت‌شده متصل است؛ شمارهٔ پیگیری به‌تنهایی مجوز دسترسی نیست.

## پنل مدیر

همهٔ مسیرهای `/api/admin/*` به نشست مدیر و نقش متناسب نیاز دارند. هر عملیات نوشتن در سطح API مجدداً مجوزسنجی می‌شود.

| روش | مسیر | حداقل نقش/کاربرد |
|---|---|---|
| POST | `/api/auth/admin/login` | ورود مدیر با شمارهٔ موبایل و رمز؛ پنج شکست متوالی حساب را ۱۵ دقیقه قفل می‌کند و IP نیز محدود می‌شود. |
| POST | `/api/auth/admin/change-password` | مدیر واردشده؛ تغییر رمز فعلی. |
| POST | `/api/auth/admin/reset` | درخواست کد بازیابی رمز مدیر با پیامک. |
| POST | `/api/auth/admin/reset/confirm` | تأیید کد پیامکی، تغییر رمز و ابطال نشست‌های قبلی مدیر. |
| GET | `/api/admin/reports?from=1404/01/01&to=1404/01/30` | حسابدار؛ گزارش جلالی، حداکثر ۳۶۶ روز و ۵۰۰۰ سفارش در هر بازه. دورهٔ مقایسه به‌صورت خودکار تعیین می‌شود. |
| PATCH | `/api/admin/settings` | مدیر؛ تنظیمات سایت و پرداخت. |
| POST | `/api/admin/upload` | کارمند؛ تصویر معتبر محصول (JPG/PNG/WebP/AVIF) تا ۵ مگابایت؛ در سرور به WebP ۸۰۰ پیکسل (زیر ۲۰۰ کیلوبایت) و نسخهٔ ۴۸۰ پیکسل تبدیل و ذخیره می‌شود. |
| POST | `/api/admin/products` | کارمند؛ ساخت محصول. |
| PATCH/DELETE | `/api/admin/products/{id}` | کارمند؛ ویرایش یا حذف محصول. |
| POST/PATCH/DELETE | `/api/admin/products/{id}/variants` | کارمند؛ مدیریت گونه‌های محصول. |
| POST/PATCH/DELETE | `/api/admin/products/{id}/images` و `/images/{imageId}` | کارمند؛ مدیریت تصویر. |
| POST/PATCH/DELETE | `/api/admin/bakeries` | کارمند؛ فهرست نانوایی‌های کاشمر در `data/bakeries.json`: افزودن، ویرایش و حذف نانوایی و محصولات با ثبت در audit log. |
| POST/PUT | `/api/admin/categories` | مدیر؛ ساخت یا مرتب‌سازی دسته‌ها. |
| PATCH/DELETE | `/api/admin/categories/{id}` | مدیر؛ ویرایش یا حذف دسته. |
| PATCH | `/api/admin/customers/{id}` | مدیر؛ تغییر وضعیت مشتری. |
| POST | `/api/admin/orders/{id}/status` | حسابدار؛ تغییر وضعیت و اعلان مشتری. |
| PATCH | `/api/admin/orders/{id}/notes` | حسابدار؛ یادداشت داخلی. |
| POST | `/api/admin/orders/{id}/paid` | حسابدار؛ تأیید کارت‌به‌کارت/رسید. |
| POST | `/api/admin/orders/{id}/receipt` | حسابدار؛ رد رسید با دلیل. |
| POST | `/api/admin/orders/{id}/refund` | حسابدار؛ ریورس کامل زرین‌پال. |
| POST | `/api/admin/orders/{id}/sms` | حسابدار؛ پیامک دستی. |
| PATCH | `/api/admin/delivery-zones/{id}` | مدیر؛ مجازبودن پرداخت در محل. |
| POST/PATCH/DELETE | `/api/admin/blog`, `/faqs`, `/pages` | مدیر؛ مدیریت محتوا. |
| | GET/POST/PATCH/DELETE | `/api/admin/discounts` و `/discounts/{id}` | مدیر؛ مدیریت کدهای تخفیف، اعمال خودکار، ترکیب و روی‌هم‌افتادن. |
| PATCH | `/api/admin/reviews/{id}`, `/testimonials/{id}` | مدیر؛ بررسی و انتشار بازخورد. |

خطاهای متداول: `400` ورودی نامعتبر، `401` نشست لازم، `403` دسترسی/مبدأ غیرمجاز، `409` تعارض وضعیت یا موجودی، `429` محدودیت نرخ (هدر `Retry-After`)، `503` پیکربندی یا سرویس وابسته در دسترس نیست.

محدودکنندهٔ عمومی نرخ در حال حاضر حافظه‌ای و مناسب یک نمونهٔ Node است؛ استقرار چند نمونه‌ای باید به store مشترک محدودیت نرخ (مانند Redis) منتقل شود. Reverse proxy باید IP مبدأ را معتبر و بازنویسی‌شده ارسال کند.
