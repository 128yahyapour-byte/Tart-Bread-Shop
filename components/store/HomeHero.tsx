import styles from "./HomeExperience.module.css";

/** سربرگ فروشگاه در صفحهٔ سفارش آنلاین: یک نانوایی، وضعیت باز بودن و اطلاعات تحویل */
export default function HomeHero() {
  const tehranHour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hour12: false }).format(new Date())
  );
  const isOpen = tehranHour >= 6 && tehranHour < 22;

  return (
    <section className={styles.storeHeader} aria-labelledby="store-title">
      <div className={styles.cover}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/content/generated/hero-2027.jpg"
          alt="نان‌های تازه از تنور سنگی مجتمع نان تارت کاشمر"
          fetchPriority="high"
          decoding="async"
          width={1024}
          height={576}
        />
        <span className={`${styles.orb} ${styles.orbGold}`} aria-hidden="true" />
        <span className={`${styles.orb} ${styles.orbRed}`} aria-hidden="true" />
        <div className={styles.coverBadges}>
          <span className={styles.coverChip}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5">
              <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z" />
              <circle cx="12" cy="10" r="2.4" />
            </svg>
            نانوایی · کاشمر
          </span>
          <span className={`${styles.statusChip} ${isOpen ? styles.statusOpen : styles.statusClosed}`}>
            {isOpen ? "باز است" : "بسته است"}
          </span>
        </div>
        <p className={styles.coverNote}>
          <span aria-hidden="true" className={styles.coverNoteDot} />
          هر روز از ۶:۰۰ صبح، نان تازه از تنور
        </p>
      </div>

      <div className={styles.identity}>
        <span className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/content/tart-logo.jpg" alt="نشان مجتمع نان تارت" width={60} height={60} decoding="async" />
        </span>
        <div className={styles.identityText}>
          <p id="store-title" className={styles.storeName}>مجتمع نان تارت</p>
          <p>نان تازهٔ تنور سنگی · از سال ۱۳۸۹ · کاشمر</p>
        </div>
      </div>

      <div className={styles.metaRow}>
        <div className={styles.metaItem}>
          <span className={styles.metaIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <circle cx="6" cy="17" r="2.5" />
              <circle cx="18" cy="17" r="2.5" />
              <path d="M4 17v-4l2-5h7l2 5h3l2 3v1h-2M8.5 17h7" />
            </svg>
          </span>
          <span>روش تحویل</span>
          <strong>حضوری یا پیک کاشمر</strong>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
          </span>
          <span>ساعت کاری</span>
          <strong>هر روز ۶:۰۰ تا ۲۲:۰۰</strong>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <path d="M6 4h3l1.6 4-2 1.5a11 11 0 0 0 5.4 5.4L15.5 13l4 1.6V18a2 2 0 0 1-2.2 2A14 14 0 0 1 4 6.2 2 2 0 0 1 6 4Z" />
            </svg>
          </span>
          <span>تلفن سفارش</span>
          <a href="tel:+985155253510">۰۵۱-۵۵۲۵۳۵۱۰</a>
        </div>
      </div>

      <div className={styles.trustLine} aria-label="مزیت‌های مجتمع نان تارت">
        <span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5">
            <path d="M12 3l7 2.6v5.5c0 4.4-2.9 7.6-7 9.4-4.1-1.8-7-5-7-9.4V5.6L12 3Z" />
            <path d="m9 12 2.2 2.2L15 10" />
          </svg>
          شناسهٔ بهداشتی محصولات سنتی
        </span>
        <span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5">
            <path d="M12 3c2.4 2.7 3.6 5.3 3.6 7.7a3.6 3.6 0 0 1-7.2 0C8.4 8.3 9.6 5.7 12 3Z" />
            <path d="M5 20c2-2.6 4.3-3.9 7-3.9s5 1.3 7 3.9" />
          </svg>
          کنترل کیفیت روزانه
        </span>
        <span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-3.5 w-3.5">
            <circle cx="12" cy="9" r="5.5" />
            <path d="m9.3 14-1.3 7 4-2.4 4 2.4-1.3-7" />
          </svg>
          دو دوره مقام نخست ملی نان
        </span>
      </div>
    </section>
  );
}
