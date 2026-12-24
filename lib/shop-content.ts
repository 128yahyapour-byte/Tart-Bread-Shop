/**
 * لایهٔ محتوا و ناوبری سایت (جدا از منطق فروشگاه).
 * فروشگاه فقط داده‌های تجاری (محصول، قیمت، سبد) را رندر می‌کند؛
 * متن‌ها و منوهای غیرفروشگاهی در همین فایل نگه‌داری می‌شوند.
 */

export const shopNav = [
  { href: "/", label: "فروشگاه" },
  { href: "/products", label: "محصولات" },
  { href: "/cart", label: "سبد خرید" },
  { href: "/b2b", label: "فروش عمده" }
] as const;

/** زیرمنوی «اطلاعات» در هدر */
export const contentSubmenu = [
  { href: "/about", label: "درباره ما" },
  { href: "/blog", label: "وبلاگ" },
  { href: "/contact", label: "تماس با ما" },
  { href: "/faq", label: "سؤالات متداول" }
] as const;

/** فهرست کامل ماژول اطلاعات (/info) */
export const contentHubItems = [
  { href: "/track", label: "پیگیری سفارش", description: "با شمارهٔ سفارش، وضعیت آماده‌سازی و تحویل را ببینید" },
  { href: "/about", label: "درباره ما", description: "مجتمع نان تارت، مجوزهای بهداشتی و مسیر روزانهٔ تولید نان" },
  { href: "/about-founder", label: "دربارهٔ بنیان‌گذار", description: "قصه و گاه‌شمار محمد یحیی‌پور، بنیان‌گذار مجتمع" },
  { href: "/honors", label: "افتخارات", description: "جشنوارهٔ ملی نان کرمان، گالری و فعالیت صنفی" },
  { href: "/schedule", label: "برنامهٔ پخت روزانه", description: "روزهای هفته و بازه‌های پخت نان‌های تارت" },
  { href: "/blog", label: "وبلاگ", description: "نوشته‌ها و مقاله‌های نان و تغذیه" },
  { href: "/faq", label: "سؤالات متداول", description: "پاسخ پرسش‌های سفارش، پرداخت، ارسال و محصولات" },
  { href: "/testimonials", label: "بازخورد مشتریان", description: "تجربهٔ خریداران از نان‌های تارت" },
  { href: "/contact", label: "تماس با ما", description: "نشانی، تلفن، ساعات کاری و راه‌های ارتباطی" },
  { href: "/shipping", label: "شرایط ارسال و بازگشت", description: "روش‌های تحویل و بازگشت نان" },
  { href: "/terms", label: "قوانین استفاده و خرید", description: "شرایط ثبت و پیگیری سفارش" },
  { href: "/privacy", label: "حریم خصوصی", description: "اطلاعاتی که ذخیره و نگه‌داری می‌شود" }
] as const;

/** متن‌های صفحهٔ فروشگاه (صفحهٔ اصلی) */
export const shopHomeCopy = {
  metadataTitle: "فروشگاه نان تارت",
  metadataDescription: "خرید آنلاین نان تازهٔ مجتمع نان تارت کاشمر؛ ویترین نان‌ها با عکس و قیمت، افزودن به سبد و فرایند سفارش.",
  eyebrow: "فروشگاه نان تازه",
  title: "نان‌های امروز",
  searchPlaceholder: "نام نان را جست‌وجو کنید…",
  searchLabel: "جست‌وجوی محصولات",
  searchSubmit: "جست‌وجو",
  searchClear: "پاک کردن جست‌وجو",
  searchEmpty: "نانی با این نام پیدا نشد؛ نام دیگری را امتحان کنید.",
  continueTitle: "ادامهٔ خرید قبلی",
  suggestTitle: "پیشنهاد برای شما",
  allTitle: "همهٔ نان‌ها",
  allLink: "همهٔ محصولات",
  resultsTitle: "نتیجهٔ جست‌وجو",
  cartLabel: "سبد خرید",
  cartRegion: "سبد خرید و ادامهٔ پرداخت",
  ctaCheckout: "ادامه و پرداخت",
  ctaBrowse: "شروع خرید",
  currency: "تومان",
  availableToday: "موجود امروز",
  outToday: "ناموجود امروز",
  lowTodayPrefix: "فقط",
  lowTodaySuffix: "عدد",
  empty: "محصولی برای فروش نیست",
  priceByCall: "قیمت روز تماس",
  missingConfig: "فروشگاه هنوز به پایگاه‌داده وصل نشده است؛ کمی بعد دوباره تلاش کنید.",
  loadError: "خواندن محصولات انجام نشد؛ صفحه را تازه کنید.",
  addLabel: "افزودن به سبد",
  addedLabel: "به سبد اضافه شد"
} as const;
