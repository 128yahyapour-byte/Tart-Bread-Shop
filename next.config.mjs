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
  "connect-src 'self' https://api.zarinpal.com https://api.kavenegar.com https://api.resend.com",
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
  // خطاهای تایپ/لینت جلوی build دیپلوی را نمی‌گیرند؛ بررسی تایپ جداگانه انجام می‌شود.
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    // همهٔ تصاویر از خود اپ سرو می‌شوند؛ دامنهٔ بیرونی لازم نیست.
    remotePatterns: []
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
