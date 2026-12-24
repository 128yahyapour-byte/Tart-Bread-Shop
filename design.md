# سیستم طراحی نان تارت

این سند سیستم طراحی قفل‌شدهٔ فروشگاه نان تارت است و از این پس مرجع همهٔ تغییرهای
رابط کاربری است. چهار منبع الهام آن در پایین آمده‌اند.

## جهت

- **محصول:** فروشگاه آنلاین نان تازهٔ مجتمع نان تارت در کاشمر؛ برای خانواده‌هایی که
  نان روزانه را با اطمینان از پخت امروز و شناسهٔ بهداشتی می‌خرند.
- **شخصیت:** گرم، دقیق، بی‌شتاب.
- **جهان:** تنور سنگی، گندم، کاغذ نان و قفسهٔ چوبی؛ رنگ‌ها از همین جهان می‌آیند.
- **لحظه‌ها:** عکاسی واقعی نان‌ها و تایپوگرافی قیمت؛ دو نقشهٔ خطی ایزومتریک
  (سبد خالی و قفسهٔ خالی) که با اشاره جان می‌گیرند.
- **امضای محصول:** دانهٔ گندم ایزومتریک هارلاین در حالت‌های خالی و ریزنشان‌های
  وضعیت موجودی به‌شکل نقطهٔ آرام، نه چیپ‌های پرصدا.

## توکن‌ها (Astryx-وار)

همهٔ رنگ‌ها، شعاع‌ها و سایه‌ها فقط از `:root` در `app/globals.css` می‌آیند و در
`tailwind.config.ts` به نام‌های معنایی نگاشت شده‌اند. هیچ مؤلفه‌ای رنگ خام نمی‌نویسد.

| نقش | متغیر | کلاس تیلویند |
| --- | --- | --- |
| متن اصلی | `--tart-ink` | `text-tart-ink` |
| متن دوم/خاموش | `--tart-ink-soft`, `--tart-muted` | `text-tart-ink-soft`, `text-tart-muted` |
| سطح و کارت | `--tart-surface`, `--tart-surface-raised` | `bg-tart-surface`, `bg-tart-surface-raised` |
| سطح فرورفته | `--tart-surface-sunken` | `bg-tart-surface-sunken` |
| خط‌ها | `--tart-line`, `--tart-line-strong` | `border-tart-line`, `border-tart-line-strong` |
| اکسنت | `--tart-accent`, `--tart-accent-strong`, `--tart-accent-soft` | `bg-tart-accent` و … |
| روی تیره | `--tart-on-dark`, `--tart-on-dark-muted`, `--tart-on-dark-accent` | `text-tart-on-dark` و … |
| شعاع کنترل/کارت/پنل | `--tart-radius-control/inner/card/panel` | `rounded-control`, `rounded-card`, `rounded-panel` |
| سایه | `--tart-shadow-sm/md` | `shadow-soft`, `shadow-hover` |

قواعد ثابت (Hallmark Floor + Unslop):

- مقیاس فاصله ۴px است؛ همهٔ padding/gap/margin روی ۴px می‌نشیند.
- یک رمپ خنثای گرم، سه نقش متنی و یک اکسنت؛ هیچ گرادیان رنگ‌به‌رنگ، هالهٔ رنگی
  یا سایهٔ سرخ روی سطوح نیست.
- متن‌ها حداقل ۱۲px؛ وزن‌ها ۴۰۰ تا ۶۰۰؛ بدون برچسب تمام‌حروف با فاصلهٔ حروف زیاد
  و بدون «ابرو» (kicker) بالای عنوان‌ها.
- کنترل‌ها شعاع ۱۲px، کارت‌ها ۱۶px، پنل‌ها ۲۰px؛ تو در توی شعاع‌ها جمع می‌زند.
- جمله‌های کوتاه بدون نقطهٔ پایانی و بدون علامت تعجب؛ اعداد فارسی و `tabular-nums`.
- حرکت فقط توجیه‌پذیر: گذار رنگ/حاشیه/سایه با منحنی `--tart-ease` و ۱۴۰–۲۰۰ms؛
  فشردن دکمه کمی کوچک می‌شود؛ `prefers-reduced-motion` همه را ساکن می‌کند.
- `overflow-x: clip` روی `html` و `body`؛ رینگ فوکوس ۳px با `:focus-visible`.
- حالت‌های خالی با نقشهٔ هارلاین، یک جملهٔ روشن و یک اقدام اصلی؛ هرگز خالیِ بی‌راه.

## مؤلفه‌ها و الگوها (21st)

- **جست‌وجوی فرمان فروشگاه** (`components/system/StoreSearch.tsx`): با `⌘K` یا
  `Ctrl+K` باز می‌شود، `role="combobox"` و `aria-activedescendant` دارد، با
  بالا/پایین و Enter جابه‌جا و باز می‌شود و نتیجه‌ها را گروه‌بندی و بی‌درنگ
  فیلتر می‌کند.
- کارت محصول با Container Query (`@container bread-card`)؛ شیت انتخاب سریع با
  کشیدن انگشت؛ نوار چسبان سبد در ناحیهٔ شست.
- حساب‌ها و پنل مدیریت از همین توکن‌ها و کلاس‌های معنایی استفاده می‌کنند؛
  توکن‌های `--admin-*` پنل دست‌نخورده می‌مانند.

## هارلاین (Hairline)

موتور و دو نقشهٔ `terrain` و `basket` با اجازهٔ MIT از
[github.com/lucasmarkes/hairline](https://github.com/lucasmarkes/hairline) در
`components/system/hairline/` پورت شده‌اند: یک حلقهٔ rAF مشترک، احترام به
کاهش حرکت، پالت از طریق `--hairline-*` (در `globals.css` به پالت تارت نگاشت
شده) و `aria-label` فارسی. استفاده: `components/system/HairlineFigure.tsx`.
