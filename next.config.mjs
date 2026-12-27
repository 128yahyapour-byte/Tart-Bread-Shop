/** @type {import('next').NextConfig} */
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://payment.zarinpal.com",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.zarinpal.com https://rest.payamak-panel.com https://api.resend.com",
  "worker-src 'self' blob:",
  "upgrade-insecure-requests"
].join("; ");

const securityHeaders = [
  ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: contentSecurityPolicy }] : []),
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-XSS-Protection", value: "0" },
  { key: "X-DNS-Prefetch-Control", value: "on" }, 
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload"
  }
];

const nextConfig = {
  // استقلال خروجی برای Docker (مسیر دیپلوی روی VPS ایرانی و پیش‌نمایش سروری)
  output: "standalone",
  // باینری‌های native کتابخانهٔ sharp برای تبدیل WebP در خروجی standalone
  experimental: {
    // کش کوتاه روتر برای جابه‌جایی بی‌درنگ میان صفحه‌های دیده‌شده و بازگشت به عقب
    staleTimes: {
      dynamic: 30,
      static: 300
    },
    outputFileTracingIncludes: {
      "/api/admin/upload": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"]
    }
  },
  // خطاهای تایپ/لینت جلوی build دیپلوی را نمی‌گیرند؛ بررسی تایپ جداگانه انجام می‌شود.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    // همهٔ تصاویر از خود اپ سرو می‌شوند؛ دامنهٔ بیرونی لازم نیست.
    remotePatterns: []
  },
  async redirects() {
    // نشانی‌های سایت استاتیک قدیم به صفحه‌های همین سایت فروشگاه می‌روند
    // تا یک وب‌سایت واحد بماند و پیوندهای قدیمی از کار نیفتند.
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/shop.html", destination: "/products", permanent: true },
      { source: "/shop", destination: "/products", permanent: true },
      { source: "/product.html", destination: "/product", permanent: true },
      { source: "/journal.html", destination: "/blog", permanent: true },
      { source: "/journal", destination: "/blog", permanent: true },
      { source: "/article-whole-wheat.html", destination: "/blog/whole-grain-bread", permanent: true },
      { source: "/article-storing-bread.html", destination: "/blog/store-bread-at-home", permanent: true },
      { source: "/article-bread-culture.html", destination: "/blog/bread-in-iranian-culture", permanent: true },
      { source: "/about-founder.html", destination: "/about-founder", permanent: true },
      /* «/bakery» دیگر به صفحهٔ قدیمی معرفی نانوایی نمی‌رود؛ پنل اختصاصی نانوایی‌ها روی همین نشانی است. */
      { source: "/bakery.html", destination: "/about", permanent: true },
      { source: "/honors.html", destination: "/honors", permanent: true },
      { source: "/schedule.html", destination: "/schedule", permanent: true },
      { source: "/contact.html", destination: "/contact", permanent: true },
      { source: "/cart.html", destination: "/cart", permanent: true },
      { source: "/checkout.html", destination: "/checkout", permanent: true },
      { source: "/shipping.html", destination: "/shipping", permanent: true },
      { source: "/privacy.html", destination: "/privacy", permanent: true },
      { source: "/terms.html", destination: "/terms", permanent: true },
      { source: "/admin.html", destination: "/admin", permanent: true },
      { source: "/assets/images/:path*", destination: "/content/:path*", permanent: true },
      { source: "/manifest.json", destination: "/manifest.webmanifest", permanent: true },
      { source: "/404.html", destination: "/", permanent: false }
    ];
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        // پنل مدیریت هرگز نباید ایندکس شود
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
      }
    ];
  }
};

export default nextConfig;
