export const SITE_ORIGIN = "https://nantart.ir";

export const BUSINESS_SAME_AS = ["https://instagram.com/nantart", "https://t.me/nantart"];

export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function titleWithBrand(title: string): string {
  return `${title} | نان تارت کاشمر — TART BREAD`;
}

/** عنوان صفحات را از پسوند برند پاک می‌کند تا قالب لایوت فقط یک بار برند را اضافه کند. */
export function cleanBrandTitle(title: string | null | undefined): string {
  if (!title) return "";
  return title
    .replace(/\s*\|\s*نان تارت کاشمر\s*—\s*TART BREAD\s*$/u, "")
    .replace(/\s*\|\s*نان تارت کاشمر\s*$/u, "")
    .trim();
}

/** اسکیمای پایهٔ کسب‌وکار و وب‌سایت که از سایت استاتیک به ریشهٔ سایت فروشگاه منتقل شده است. */
export function businessJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Bakery", "LocalBusiness", "Organization"],
        "@id": `${SITE_ORIGIN}/#bakery`,
        name: "مجتمع نان تارت",
        alternateName: "TART BREAD",
        url: `${SITE_ORIGIN}/`,
        description: "نخستین واحد تولیدی نان شهرستان کاشمر با مجوزهای بهداشتی دانشگاه علوم پزشکی و آزمایشگاه کنترل کیفیت.",
        logo: `${SITE_ORIGIN}/content/tart-logo.jpg`,
        image: `${SITE_ORIGIN}/content/award-ceremony-keraman.jpg`,
        address: {
          "@type": "PostalAddress",
          addressLocality: "کاشمر",
          addressRegion: "خراسان رضوی",
          addressCountry: "IR",
          streetAddress: "بلوار سید مرتضی، انتهای میلان، سازمان تعاون روستایی"
        },
        telephone: "+985155253510",
        openingHours: "Mo-Su 06:00-22:00",
        priceRange: "تماس برای قیمت روز",
        slogan: "ما نام کاشمر را با نان کاشمر پرآوازه می‌کنیم.",
        sameAs: BUSINESS_SAME_AS,
        areaServed: { "@type": "City", name: "کاشمر" },
        founder: { "@id": `${SITE_ORIGIN}/#founder` },
        employee: { "@type": "QuantitativeValue", value: 15, unitText: "نفر" },
        award: "مقام نخست جشنواره ملی نان کرمان در دو دوره پیاپی"
      },
      {
        "@type": "Person",
        "@id": `${SITE_ORIGIN}/#founder`,
        name: "محمد یحیی‌پور",
        birthDate: "1983",
        jobTitle: "کارآفرین، بنیان‌گذار مجتمع نان تارت و رئیس اتحادیه نانوایان شهرستان کاشمر",
        image: `${SITE_ORIGIN}/content/founder-mohammad-yahyapour.jpg`,
        worksFor: { "@id": `${SITE_ORIGIN}/#bakery` },
        description: "متولد ۱۳۶۲؛ آغاز فعالیت صنفی در سال ۱۳۹۴ و رئیس اتحادیه نانوایان کاشمر از سال ۱۴۰۲."
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        url: `${SITE_ORIGIN}/`,
        name: "مجتمع نان تارت",
        inLanguage: "fa-IR",
        publisher: { "@id": `${SITE_ORIGIN}/#bakery` }
      }
    ]
  };
}
