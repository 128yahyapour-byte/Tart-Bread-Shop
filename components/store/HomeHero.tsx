import Link from "next/link";
import { formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";
import styles from "./HomeExperience.module.css";

export type HeroProduct = {
  name: string;
  slug: string;
  price: number;
  imageUrl: string | null;
  imageAlt: string;
  categoryName: string | null;
};

const marqueeItems = [
  "آرد کامل",
  "تنور سنگی",
  "پخت روزانه",
  "شناسهٔ بهداشتی",
  "کاشمر از ۱۳۸۹",
  "نان تازهٔ امروز"
];

export default function HomeHero({ product }: { product: HeroProduct | null }) {
  const titleLineOne = ["نانِ", "امروز،"];
  const titleLineTwo = ["از", "تنورِ", "کاشمر."];
  const heroImage = product?.imageUrl ?? "/content/bread/tanoori-3.webp";
  const heroImageAlt = product?.imageUrl ? product.imageAlt : "نان تنوری تازه از تنور نان تارت کاشمر";

  return (
    <>
      <section className={styles.hero} aria-labelledby="home-hero-title">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.heroKicker}>مجتمع نان تارت · کاشمر · از سال ۱۳۸۹</p>
            <h1 id="home-hero-title" className={styles.heroTitle}>
              <span className={styles.titleLine}>
                {titleLineOne.map((word, index) => (
                  <span
                    key={word}
                    className={styles.titleWord}
                    style={{ animationDelay: `${80 + index * 90}ms` }}
                  >
                    {word}
                  </span>
                ))}
              </span>
              <span className={styles.titleLine}>
                {titleLineTwo.map((word, index) => (
                  <span
                    key={word}
                    className={`${styles.titleWord} ${word.includes("کاشمر") ? styles.titleAccent : ""}`}
                    style={{ animationDelay: `${260 + index * 90}ms` }}
                  >
                    {word}
                  </span>
                ))}
              </span>
            </h1>
            <p className={styles.heroLede}>
              نانی که صبح زود در تنور سنگی کاشمر جان می‌گیرد؛ با آرد کامل، نظارت بهداشتی و دستِ نانوایانی که
              نام شهر را سر سفره‌ها می‌برند. انتخاب امروز شما، از همین‌جا شروع می‌شود.
            </p>
            <div className={styles.heroActions}>
              <Link href="#products" className={styles.heroPrimary}>
                دیدن نان‌های امروز
                <span aria-hidden="true">↓</span>
              </Link>
              <Link href="/about" className={styles.heroGhost}>
                قصهٔ مجتمع تارت
              </Link>
            </div>
            <div className={styles.heroStats} aria-label="چند واقعیت از مجتمع نان تارت">
              <div className={styles.heroStat}>
                <strong className="font-nums">۱۳۸۹</strong>
                <span>آغاز پخت در کاشمر</span>
              </div>
              <div className={styles.heroStat}>
                <strong className="font-nums">۱۵ نفر</strong>
                <span>اشتغال مستقیم</span>
              </div>
              <div className={styles.heroStat}>
                <strong>۲ دوره</strong>
                <span>مقام نخست ملی نان</span>
              </div>
              <div className={styles.heroStat}>
                <strong>هر روز</strong>
                <span>پخت تازه در تنور</span>
              </div>
            </div>
          </div>

          <div className={styles.heroVisual} aria-hidden="false">
            <div className={styles.halo} aria-hidden="true" />
            <svg className={styles.stamp} viewBox="0 0 120 120" aria-hidden="true">
              <defs>
                <path id="tart-circle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
              </defs>
              <text>
                <textPath href="#tart-circle">TART BREAD • KASHMAR • نان تارت • از ۱۳۸۹ •</textPath>
              </text>
            </svg>
            <figure className={styles.imageArch}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroImage}
                srcSet={breadSrcSet(heroImage)}
                sizes="(min-width: 768px) 38vw, 78vw"
                alt={heroImageAlt}
                fetchPriority="high"
                decoding="async"
              />
              <figcaption className={styles.imageCaption}>
                <strong>{product ? product.name : "نان تنوری تازه"}</strong>
                <span>{product?.categoryName ? `${product.categoryName} · پخت امروز` : "پخت امروز در کاشمر"}</span>
              </figcaption>
            </figure>
            <div className={`${styles.floatCard} ${styles.floatCardA}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/content/bread/sangak-sesame.webp"
                srcSet={breadSrcSet("/content/bread/sangak-sesame.webp")}
                sizes="112px"
                alt="نان سنگک کنجدی تازه"
                loading="lazy"
                decoding="async"
              />
            </div>
            {product && (
              <div className={`${styles.floatCard} ${styles.floatCardB}`}>
                <span className={styles.floatThumb}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={product.imageUrl ?? "/content/bread/baguette-4pack.webp"}
                    srcSet={breadSrcSet(product.imageUrl) ?? undefined}
                    sizes="58px"
                    alt={product.imageAlt}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <Link href={`/products/${product.slug}`} className={styles.floatMeta}>
                  <strong>{product.name}</strong>
                  <span>{product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className={styles.scrollCue} aria-hidden="true">
          پایین
        </div>
      </section>

      <div className={styles.marquee} aria-hidden="true">
        <div className={styles.marqueeTrack}>
          {[...marqueeItems, ...marqueeItems, ...marqueeItems, ...marqueeItems].map((item, index) => (
            <span className={styles.marqueeItem} key={`${item}-${index}`}>
              {item}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
