import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import ServiceWorkerRegister from "./ServiceWorkerRegister";
import AppNavigation from "@/components/system/AppNavigation";
import ThemeInit from "@/modules/shared/ThemeInit";
import { businessJsonLd, safeJsonLd } from "@/lib/seo";
import "./globals.css";

/* فونت‌های سلف‌هاست — بدون CDN گوگل (قابل دسترس در ایران) */
const vazirmatn = localFont({
  src: [
    { path: "./fonts/Vazirmatn-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Vazirmatn-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/Vazirmatn-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/Vazirmatn-ExtraBold.woff2", weight: "800", style: "normal" }
  ],
  variable: "--font-vazirmatn",
  display: "swap",
  preload: true
});

const spaceGrotesk = localFont({
  src: [{ path: "./fonts/SpaceGrotesk-Variable.woff2", weight: "300 700", style: "normal" }],
  variable: "--font-space-grotesk",
  display: "swap",
  preload: true
});

const ogImage = {
  url: "/content/og-tart-bread.png",
  width: 1200,
  height: 630,
  alt: "نان تارت کاشمر — TART BREAD"
};

export const metadata: Metadata = {
  title: { default: "نان تارت کاشمر — TART BREAD", template: "%s | نان تارت کاشمر — TART BREAD" },
  description:
    "نان تازهٔ سالم با شناسهٔ بهداشتی در کاشمر؛ مجوز دانشگاه علوم پزشکی، آزمایشگاه کنترل کیفیت و پخت با عشق از سال ۱۳۸۹. سفارش آنلاین نان و برنامهٔ پخت روزانه.",
  metadataBase: new URL("https://nantart.ir"),
  applicationName: "مجتمع نان تارت",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/content/tart-logo.jpg", type: "image/jpeg", sizes: "640x640" }
    ],
    apple: [{ url: "/content/tart-logo.jpg", sizes: "640x640", type: "image/jpeg" }]
  },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    siteName: "مجتمع نان تارت",
    title: "نان تارت کاشمر — TART BREAD",
    description: "ما نام کاشمر را با نان کاشمر پرآوازه می‌کنیم.",
    images: [ogImage]
  },
  twitter: {
    card: "summary_large_image",
    title: "نان تارت کاشمر — TART BREAD",
    description: "مجتمع نان تارت کاشمر؛ نان تازهٔ تنوری و نان با آرد کامل برای سفرهٔ خانواده‌ها.",
    images: ["/content/og-tart-bread.png"]
  },
  robots: { index: true, follow: true, "max-image-preview": "large" }
};

export const viewport: Viewport = {
  themeColor: "#D92626",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme پیش از آب‌گذاری توسط ThemeInit روی html گذاشته می‌شود؛ این اختلاف عمدی است.
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} ${spaceGrotesk.variable}`} suppressHydrationWarning>
      <body className="font-sans">
        <ThemeInit />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(businessJsonLd()) }} />
        <ServiceWorkerRegister />
        <AppNavigation />
        {children}
      </body>
    </html>
  );
}
