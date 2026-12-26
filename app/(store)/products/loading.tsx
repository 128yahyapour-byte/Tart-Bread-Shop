import styles from "@/components/cart/ProductCatalog.module.css";

export default function ProductsLoading() {
  return (
    <div className={`${styles.catalogRoot} product-catalog-root`} aria-busy="true" aria-label="در حال بارگذاری محصولات">
      <div className={styles.pageShell}>
        <div className={styles.catalogHead}>
          <div>
            <div className={styles.skeletonBlock} style={{ height: 12, width: 110 }} />
            <div className={styles.skeletonBlock} style={{ height: 28, width: 160, marginTop: 10 }} />
          </div>
          <div className={styles.skeletonBlock} style={{ height: 28, width: 64 }} />
        </div>
        <div className={styles.stickyTools}>
          <div className={styles.toolbar}>
            <div className={`${styles.skeletonBlock} ${styles.skeletonSearch}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonFilter}`} />
          </div>
          <div className={styles.tabs} aria-hidden="true">
            <div className={`${styles.skeletonBlock} ${styles.skeletonTab}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonTab}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonTab}`} />
          </div>
        </div>
        <div className={styles.skeletonList}>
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
