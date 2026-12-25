import styles from "@/components/cart/ProductCatalog.module.css";

export default function ProductsLoading() {
  return (
    <div className={`${styles.catalogRoot} product-catalog-root`} aria-busy="true" aria-label="در حال بارگذاری محصولات">
      <div className={styles.pageShell}>
        <div className={styles.topBar}>
          <div className={styles.topActions}>
            <div className={`${styles.skeletonBlock} ${styles.iconButton}`} />
            <div className={`${styles.skeletonBlock} ${styles.iconButton}`} />
          </div>
          <div className={styles.tabs}>
            <div className={`${styles.skeletonBlock} w-24`} style={{ height: 18, margin: "15px 12px" }} />
            <div className={`${styles.skeletonBlock} w-20`} style={{ height: 18, margin: "15px 12px" }} />
            <div className={`${styles.skeletonBlock} w-28`} style={{ height: 18, margin: "15px 12px" }} />
          </div>
        </div>
        <div className={styles.skeletonList}>
          <div style={{ padding: "16px 16px 0" }}>
            <div className={`${styles.skeletonBlock}`} style={{ height: 20, width: 112 }} />
          </div>
          {Array.from({ length: 4 }, (_, index) => (
            <div className={styles.skeletonRow} key={index} aria-hidden="true">
              <div className={`${styles.skeletonBlock} ${styles.skeletonImage}`} />
              <div className={styles.skeletonLines}>
                <div className={`${styles.skeletonBlock} ${styles.skeletonLine}`} />
                <div className={`${styles.skeletonBlock} ${styles.skeletonShortLine}`} />
              </div>
              <div className={`${styles.skeletonBlock} ${styles.skeletonPrice}`} />
              <div className={`${styles.skeletonBlock} ${styles.skeletonButton}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
