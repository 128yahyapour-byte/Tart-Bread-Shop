/**
 * نام سادهٔ دستگاه/مرورگر از رشتهٔ user_agent برای فهرست نشست‌های حساب.
 * بدون کتابخانهٔ بیرونی؛ الگوهای شناخته‌شدهٔ مرورگرها و سیستم‌عامل‌ها به فارسی
 * خوانا تبدیل می‌شوند و دستگاه/مرورگر ناشناخته نام عمومی می‌گیرد.
 */
export function sessionDeviceLabel(userAgent: string | null | undefined): string {
  const ua = String(userAgent ?? "").trim();
  if (!ua) return "دستگاه ناشناس";

  const platform = /iPhone/i.test(ua)
    ? "آیفون"
    : /iPad/i.test(ua)
      ? "آیپد"
      : /iPod/i.test(ua)
        ? "آیپاد"
        : /Android/i.test(ua)
          ? "اندروید"
          : /Windows/i.test(ua)
            ? "ویندوز"
            : /Macintosh|Mac OS X/i.test(ua)
              ? "مک"
              : /CrOS/i.test(ua)
                ? "کروم‌بوک"
                : /Linux/i.test(ua)
                  ? "لینوکس"
                  : "";

  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /OPR\/|Opera/i.test(ua)
      ? "Opera"
      : /SamsungBrowser/i.test(ua)
        ? "سامسونگ اینترنت"
        : /Firefox|FxiOS/i.test(ua)
          ? "فایرفاکس"
          : /CriOS|Chrome\//i.test(ua)
            ? "کروم"
            : /Safari/i.test(ua)
              ? "سافاری"
              : /MSIE|Trident/i.test(ua)
                ? "اینترنت اکسپلورر"
                : "";

  if (browser && platform) return `${browser} روی ${platform}`;
  if (browser) return browser;
  if (platform) return platform;
  return "مرورگر ناشناس";
}
