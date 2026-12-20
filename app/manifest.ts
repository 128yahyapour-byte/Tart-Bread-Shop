import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مجتمع نان تارت",
    short_name: "نان تارت",
    description: "مجتمع نان تارت کاشمر؛ نان تازهٔ تنوری و نان با آرد کامل، سفارش آنلاین و برنامهٔ پخت روزانه.",
    lang: "fa",
    dir: "rtl",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FDF8F0",
    theme_color: "#D92626",
    icons: [
      { src: "/content/tart-logo.jpg", sizes: "640x640", type: "image/jpeg", purpose: "any" },
      { src: "/content/tart-logo-320.webp", sizes: "320x320", type: "image/webp", purpose: "any" },
      { src: "/content/tart-logo-320.webp", sizes: "320x320", type: "image/webp", purpose: "maskable" },
      { src: "/content/tart-logo.jpg", sizes: "any", type: "image/jpeg", purpose: "maskable" },
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
    ]
  };
}
