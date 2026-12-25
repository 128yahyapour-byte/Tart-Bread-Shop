import Link from "next/link";
import { breadSrcSet } from "@/lib/images";
import styles from "./HomeExperience.module.css";

type FaqPreview = { id: string; question: string; answer: string };

const steps: [string, string, string][] = [
  [
    "۰۱",
    "آرد کامل و مواد تأییدشده",
    "آرد و مواد اولیه بر اساس نیاز روز انتخاب می‌شوند؛ شناسهٔ بهداشتی و کنترل کیفیت، شرط عبور هر محموله است."
  ],
  [
    "۰۲",
    "تنور سنگی، دستِ نانوا",
    "خمیر در تنور سنگی جان می‌گیرد؛ پوستهٔ طلایی و بافت گرم، حاصل تجربهٔ سال‌ها پخت روزانه در کاشمر است."
  ],
  [
    "۰۳",
    "از تنور تا سفرهٔ شما",
    "نان تازه همان روز در ویترین تارت یا با پیک داخل کاشمر به دستتان می‌رسد؛ سفارش آنلاین فقط برای نان‌های امروز است."
  ]
];

export default function HomeStory({ faqs }: { faqs: FaqPreview[] }) {
  return (
    <>
      <div className={styles.storyWrap}>
        <section className={`${styles.storyBlock} scroll-reveal`} aria-labelledby="home-craft-title">
          <header className={styles.sectionHead}>
            <p className={styles.eyebrow}>امضای تارت</p>
            <h2 id="home-craft-title" className={styles.sectionTitle}>
              از گندم تا قرص نان؛
              <br />
              با دست‌هایی که عادت به دقت دارند.
            </h2>
            <p className={styles.sectionLede}>
              هر قرص نان تارت مسیر کوتاهی از تنور تا سفره طی می‌کند، اما پشت این مسیر کوتاه، سال‌ها تجربه، نظارت
              بهداشتی و احترام به نانِ روزانهٔ مردم کاشمر ایستاده است.
            </p>
          </header>

          <div className={styles.craftGrid}>
            <figure className={styles.craftImageCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/content/bread/tanoori-3.webp"
                srcSet={breadSrcSet("/content/bread/tanoori-3.webp")}
                sizes="(min-width: 768px) 58vw, 94vw"
                alt="نان تنوری تازه با آرد کامل از تنور سنگی"
                loading="lazy"
                decoding="async"
              />
              <figcaption className={styles.craftCaption}>
                <strong>تنور روشن است؛ نان امروز در راه است.</strong>
                <span>پخت روزانه در مجتمع نان تارت کاشمر · شناسهٔ بهداشتی محصولات سنتی</span>
              </figcaption>
            </figure>
            <div className={styles.stepList}>
              {steps.map(([number, title, text]) => (
                <article key={number} className={styles.stepCard}>
                  <span className={styles.stepNumber} aria-hidden="true">{number}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className={styles.storyWrap}>
        <section className={`${styles.storyBlock} scroll-reveal`} aria-labelledby="home-founder-title">
          <div className={styles.founderGrid}>
            <figure className={styles.founderFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/content/founder-mohammad-yahyapour-900.webp"
                srcSet="/content/founder-mohammad-yahyapour-480.webp 480w, /content/founder-mohammad-yahyapour-900.webp 900w"
                sizes="(min-width: 768px) 34vw, 90vw"
                alt="پرترهٔ محمد یحیی‌پور، بنیان‌گذار مجتمع نان تارت"
                width={900}
                height={900}
                loading="lazy"
                decoding="async"
              />
            </figure>
            <div>
              <p className={styles.eyebrow}>آدم‌های پشت نان</p>
              <h2 id="home-founder-title" className={styles.sectionTitle}>
                محمد یحیی‌پور؛ از یک باور تا نانِ یک شهر.
              </h2>
              <blockquote className={styles.quote}>
                «نان خوب، بخشی از هویت هر شهر است.»
              </blockquote>
              <p className={styles.sectionLede}>
                بنیان‌گذار مجتمع نان تارت، متولد ۱۳۶۲ در کاشمر؛ کارآفرینی که از سال ۱۳۸۹ اشتغال و نان سالم را کنار
                هم نشاند و از سال ۱۴۰۲ ریاست اتحادیهٔ نانوایان کاشمر را بر عهده دارد.
              </p>
              <div className={styles.factGrid}>
                <div className={styles.fact}>
                  <strong className="font-nums">۱۳۸۹</strong>
                  <span>سال تأسیس مجتمع</span>
                </div>
                <div className={styles.fact}>
                  <strong>دو دورهٔ پیاپی</strong>
                  <span>مقام نخست ملی نان کرمان</span>
                </div>
                <div className={styles.fact}>
                  <strong>رئیس اتحادیه</strong>
                  <span>نانوایان کاشمر از ۱۴۰۲</span>
                </div>
              </div>
              <Link href="/about-founder" className={styles.textLink}>
                خواندن قصهٔ کامل محمد یحیی‌پور
                <span aria-hidden="true">←</span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      <section className={`${styles.honorsBand} scroll-reveal`} aria-labelledby="home-honors-title">
        <div className={styles.storyWrap}>
          <div className={styles.storyBlock}>
            <header className={styles.sectionHead}>
              <p className={styles.eyebrow}>افتخار کاشمر</p>
              <h2 id="home-honors-title" className={styles.sectionTitle}>
                دو دوره مقام نخست؛
                <br />
                در سکوی ملی نان کرمان.
              </h2>
              <p className={styles.sectionLede}>
                تلاش نانوایان کاشمر در چهارمین جشنوارهٔ ملی نان کرمان دیده شد و مجتمع نان تارت دو دورهٔ پیاپی
                مقام نخست را به خانه برد. این افتخار، نتیجهٔ سال‌ها پخت بی‌وقفه و تعهد به کیفیت است.
              </p>
            </header>
            <div className={styles.honorsGrid}>
              <figure className={`${styles.honorFigure} ${styles.honorWide}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/content/award-ceremony-keraman-1280.webp"
                  srcSet="/content/award-ceremony-keraman-640.webp 640w, /content/award-ceremony-keraman-1280.webp 1280w"
                  sizes="(min-width: 768px) 56vw, 94vw"
                  alt="آیین اختتامیه چهارمین جشنواره ملی نان کرمان"
                  loading="lazy"
                  decoding="async"
                />
                <figcaption>آیین اختتامیه · چهارمین جشنوارهٔ ملی نان کرمان</figcaption>
              </figure>
              <figure className={`${styles.honorFigure} ${styles.honorTall}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/content/award-moment-keraman-900.webp"
                  srcSet="/content/award-moment-keraman-480.webp 480w, /content/award-moment-keraman-900.webp 900w"
                  sizes="(min-width: 768px) 34vw, 94vw"
                  alt="لحظهٔ دریافت لوح مقام نخست جشنواره ملی نان کرمان"
                  loading="lazy"
                  decoding="async"
                />
                <figcaption>لحظهٔ دریافت لوح · مقام نخست</figcaption>
              </figure>
            </div>
            <div className={styles.honorsActions}>
              <Link href="/honors" className={styles.honorsLink}>
                دیدن گالری افتخارات
              </Link>
              <Link href="/about" className={styles.honorsLink}>
                آشنایی با مجتمع تارت
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.storyWrap}>
        <section className={`${styles.storyBlock} scroll-reveal`} aria-labelledby="home-faq-title">
          <header className={styles.sectionHead}>
            <p className={styles.eyebrow}>پیش از سفارش</p>
            <h2 id="home-faq-title" className={styles.sectionTitle}>
              پرسش‌های رایج دربارهٔ نان تارت.
            </h2>
            <p className={styles.sectionLede}>
              چند پاسخ کوتاه برای اینکه با خیال راحت انتخاب کنید. پاسخ همهٔ پرسش‌ها در صفحهٔ پرسش‌های متداول آمده است.
            </p>
          </header>
          {faqs.length > 0 ? (
            <div className={styles.faqList}>
              {faqs.map((faq) => (
                <details key={faq.id} className={styles.faqItem}>
                  <summary>
                    <span>{faq.question}</span>
                    <span className={styles.faqPlus} aria-hidden="true">+</span>
                  </summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          ) : (
            <p className={styles.sectionLede}>فعلاً پرسشی ثبت نشده است؛ برای راهنمایی با مجتمع تماس بگیرید.</p>
          )}
          <Link href="/faq" className={styles.textLink}>
            دیدن همهٔ پرسش‌ها
            <span aria-hidden="true">←</span>
          </Link>
        </section>
      </div>

      <section className={`${styles.ctaWrap} scroll-reveal`} aria-labelledby="home-cta-title">
        <div className={styles.ctaPanel}>
          <h2 id="home-cta-title" className={styles.ctaTitle}>
            نان امروزتان را از تنور تارت بگیرید.
          </h2>
          <p className={styles.ctaText}>
            فهرست نان‌های امروز را ببینید، موجودی همان لحظه را ببینید و سفارش‌تان را برای تحویل حضوری یا ارسال با
            پیک ثبت کنید. هر روز، از ۶ صبح تا ۲۲ شب در کنار شما هستیم.
          </p>
          <div className={styles.ctaActionsWrap}>
            <div className={styles.ctaActions}>
              <Link href="/products" className={styles.ctaPrimary}>
                دیدن نان‌های امروز
              </Link>
              <Link href="/contact" className={styles.ctaGhost}>
                تماس و نشانی
              </Link>
            </div>
            <a href="tel:+985155253510" className={styles.ctaCall}>
              <span aria-hidden="true">☎</span>
              ۰۵۱-۵۵۲۵۳۵۱۰
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
