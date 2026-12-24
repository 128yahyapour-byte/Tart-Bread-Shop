import styles from "@/components/cart/ProductCatalog.module.css";

export default function ProductsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-10" aria-busy="true" aria-label="در حال بارگذاری فروشگاه">
      <div className="h-9 w-56 rounded-control bg-tart-surface-sunken" />
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="h-44 rounded-panel bg-tart-surface-sunken sm:col-span-2 sm:row-span-2 sm:h-60" />
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-24 rounded-card bg-tart-surface-sunken" />)}
      </div>
      <div className="mt-7 h-14 rounded-card bg-tart-surface-sunken" />
      <div className={`mt-5 ${styles.skeletonGrid}`}>
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className={styles.skeletonCard} aria-hidden="true">
            <div className={`${styles.skeletonBlock} ${styles.skeletonImage}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonLine}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonShortLine}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonButton}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
