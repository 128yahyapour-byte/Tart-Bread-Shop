/**
 * متغیرهای محیطی — هرگز کلید در کد نمی‌آید. اگر پیکربندی نباشد، برنامه با
 * پیام فارسیِ روشن کار می‌کند و crash نمی‌کند (برای پیش‌نمایش و تست محلی).
 *
 * پایگاه‌دادهٔ خودمان روی سرور شخصی است؛ تنها متغیر اجباری DATABASE_URL است.
 */
const zarinpalMerchantId = process.env.ZARINPAL_MERCHANT_ID ?? "";
const paymentTestModeFlag = (process.env.PAYMENT_TEST_MODE ?? "").trim().toLowerCase();
/* پرداخت آزمایشی: با PAYMENT_TEST_MODE=true اجباری، با false خاموش. بدون این
   متغیر فقط بیرون از production و در نبود پذیرندهٔ زرین‌پال خودکار روشن می‌شود؛
   در سرور واقعی هرگز خودکار روشن نمی‌شود تا درگاه شبیه‌سازی‌شده راه پرداخت
   بدون پول باز نکند. */
const paymentTestMode =
  paymentTestModeFlag === "true" ||
  paymentTestModeFlag === "1" ||
  (!["false", "0"].includes(paymentTestModeFlag) &&
    process.env.NODE_ENV !== "production" &&
    !zarinpalMerchantId);

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir",
  zarinpalMerchantId,
  paymentTestMode,
  /* زیرساخت پیامک فراپیامک (payamak-panel) */
  farapayamakUsername: process.env.FARAPAYAMAK_USERNAME ?? "",
  farapayamakPassword: process.env.FARAPAYAMAK_PASSWORD ?? "",
  farapayamakSender: process.env.FARAPAYAMAK_SENDER ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  resendFromEmail: process.env.RESEND_FROM_EMAIL ?? "orders@nantart.ir",
  webPushPrivateKey: (
    process.env.VAPID_PRIVATE_KEY || "wsjOWmMdQrSSLdsDDd79Yf_Y0y3TRuIFRCwtNMZYkmM"
  ).trim(),
  webPushPublicKey: (
    process.env.VAPID_PUBLIC_KEY ||
    "BNTx2jcDtyginVFHiflUn29bDPKoHD52fQPgL3eSQ_qbqv3BjVirAFYR2i0nKmZd2hlmcmlC9ofdLbJx_y7-ezM"
  ).trim(),
  webPushSubject: process.env.VAPID_SUBJECT || "mailto:128yahyapour@gmail.com"
};

/** پرداخت آنلاین فعال است: یا پذیرندهٔ واقعی زرین‌پال هست، یا درگاه آزمایشی روشن است. */
export function isOnlinePaymentAvailable(): boolean {
  return Boolean(env.zarinpalMerchantId) || env.paymentTestMode;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(env.databaseUrl);
}

export function missingConfigMessage(): string {
  return "پایگاه‌داده متصل نیست. متغیر DATABASE_URL را در محیط سرور تنظیم کنید تا داده‌های واقعی نمایش داده شود؛ در این حالت، محتوای پایه از فایل‌های داخلی خوانده می‌شود.";
}
