/**
 * متغیرهای محیطی — هرگز کلید در کد نمی‌آید. اگر پیکربندی نباشد، برنامه با
 * پیام فارسیِ روشن کار می‌کند و crash نمی‌کند (برای پیش‌نمایش و تست محلی).
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir",
  zarinpalMerchantId: process.env.ZARINPAL_MERCHANT_ID ?? "",
  kavenegarApiKey: process.env.KAVENEGAR_API_KEY ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  resendFromEmail: process.env.RESEND_FROM_EMAIL ?? "orders@nantart.ir"
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

export function missingConfigMessage(): string {
  return "پایگاه‌داده متصل نیست. متغیرهای SUPABASE را در محیط سرور تنظیم کنید تا داده‌های واقعی نمایش داده شود؛ در این حالت، محتوای پایه از فایل‌های داخلی خوانده می‌شود.";
}
