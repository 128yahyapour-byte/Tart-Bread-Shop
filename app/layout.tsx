import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import ServiceWorkerRegister from "./ServiceWorkerRegister";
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

export const metadata: Metadata = {
  title: { default: "نان تارت کاشمر — TART BREAD", template: "%s | نان تارت کاشمر — TART BREAD" },
  description:
    "نان تازهٔ سالم با شناسهٔ بهداشتی در کاشمر؛ مجوز دانشگاه علوم پزشکی، آزمایشگاه کنترل کیفیت و پخت با عشق از سال ۱۳۸۹.",
  metadataBase: new URL("https://nantart.ir"),
  openGraph: {
    type: "website",
    locale: "fa_IR",
    siteName: "مجتمع نان تارت",
    url: "https://nantart.ir"
  },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  themeColor: "#D92626",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} ${spaceGrotesk.variable}`}>
      <body className="font-sans"><ServiceWorkerRegister />{children}</body>
    </html>
  );
}
