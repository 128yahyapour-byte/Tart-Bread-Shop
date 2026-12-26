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
          src="/content/bread/tanoori-5.webp"
          alt="ویترین نان‌های تازهٔ مجتمع نان تارت کاشمر"
          fetchPriority="high"
          decoding="async"
        />
        <div className={styles.coverBadges}>
          <span className={styles.coverChip}>نانوایی · کاشمر</span>
          <span className={`${styles.statusChip} ${isOpen ? styles.statusOpen : styles.statusClosed}`}>
            {isOpen ? "باز است" : "بسته است"}
          </span>
        </div>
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
          <span>روش تحویل</span>
          <strong>حضوری یا پیک کاشمر</strong>
        </div>
        <div className={styles.metaItem}>
          <span>ساعت کاری</span>
          <strong>هر روز ۶:۰۰ تا ۲۲:۰۰</strong>
        </div>
        <div className={styles.metaItem}>
          <span>تلفن سفارش</span>
          <a href="tel:+985155253510">۰۵۱-۵۵۲۵۳۵۱۰</a>
        </div>
      </div>

      <div className={styles.trustLine} aria-label="مزیت‌های مجتمع نان تارت">
        <span>شناسهٔ بهداشتی محصولات سنتی</span>
        <span>کنترل کیفیت روزانه</span>
        <span>دو دوره مقام نخست ملی نان</span>
      </div>
    </section>
  );
}
