"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type MouseEvent, type PointerEvent } from "react";
import { formatToman, faNumber } from "@/lib/money";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";
import { useCart } from "@/components/cart/CartProvider";
import { flyToCart } from "@/components/cart/flyToCart";
import HairlineFigure from "@/components/system/HairlineFigure";
import styles from "./ProductCatalog.module.css";

type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  healthId: string | null;
  availableToday: boolean;
  remaining: number;
  minQty: number;
  maxQty: number;
  featured: boolean;
  isNew: boolean;
  isPopular: boolean;
  categoryId: string | null;
  categoryName: string | null;
  weightGrams: number | null;
  piecesCount: number | null;
  imageUrl: string | null;
  imageSrcSet: string | null;
  imageAlt: string;
};

type CatalogCategory = { id: string; name: string; slug: string };
type FilterState = { category: string; q: string; availability: string; min: string; max: string; sort: string; page: number };
type StockTone = "in" | "low" | "out";

const sortOptions = [
  ["featured", "پیشنهاد تارت"],
  ["new", "تازه‌ترین"],
  ["popular", "پرطرفدارترین"],
  ["price_asc", "ارزان‌ترین"],
  ["price_desc", "گران‌ترین"]
] as const;

function ProductSkeletons() {
  return (
    <div className={styles.skeletonList} aria-label="در حال بارگذاری محصولات" aria-live="polite">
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
  );
}

/** برچسب وزن یا تعداد بسته؛ همان شکل کوتاه «یک بسته» یا «۱ کیلوگرم» */
function packageLabel(product: CatalogProduct): string {
  if (product.weightGrams && product.weightGrams > 0) {
    if (product.weightGrams >= 1000 && product.weightGrams % 1000 === 0) {
      return `${faNumber(product.weightGrams / 1000)} کیلوگرم`;
    }
    return `${faNumber(product.weightGrams)} گرم`;
  }
  if (product.piecesCount && product.piecesCount > 0) {
    return product.piecesCount === 1 ? "یک بسته" : `${faNumber(product.piecesCount)} عدد`;
  }
  return "یک بسته";
}

function stockOf(product: CatalogProduct): { tone: StockTone; text: string } {
  if (!product.availableToday || product.remaining === 0) return { tone: "out", text: "ناموجود امروز" };
  if (product.remaining > 0 && product.remaining <= 5) return { tone: "low", text: `فقط ${faNumber(product.remaining)} عدد` };
  return { tone: "in", text: "موجود امروز" };
}

export default function ProductCatalog({
  products,
  categories,
  filters,
  totalCount,
  pages,
  isSignedIn,
  favoriteIds,
  waitingIds
}: {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  featuredProduct?: CatalogProduct | null;
  filters: FilterState;
  totalCount: number;
  pages: number;
  isSignedIn: boolean;
  favoriteIds: string[];
  waitingIds: string[];
}) {
  const router = useRouter();
  const { add, items } = useCart();
  const [isPending, startTransition] = useTransition();
  const [minPrice, setMinPrice] = useState(filters.min);
  const [maxPrice, setMaxPrice] = useState(filters.max);
  const [searchQuery, setSearchQuery] = useState(filters.q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetProduct, setSheetProduct] = useState<CatalogProduct | null>(null);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [dragOffset, setDragOffset] = useState(0);
  const [added, setAdded] = useState(false);
  const dragRef = useRef<{ startY: number; startedAt: number; lastY: number; lastAt: number } | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeSheetRef = useRef<() => void>(() => {});
  const favoriteSet = new Set(favoriteIds);
  const waitingSet = new Set(waitingIds);

  useEffect(() => {
    setMinPrice(filters.min);
    setMaxPrice(filters.max);
    setSearchQuery(filters.q);
  }, [filters.min, filters.max, filters.q]);

  useEffect(() => {
    if (!sheetProduct) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSheetRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sheetProduct]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  function buildUrl(changes: Partial<FilterState>) {
    const next = { ...filters, ...changes };
    const params = new URLSearchParams();
    if (next.category) params.set("category", next.category);
    if (next.q.trim()) params.set("q", next.q.trim());
    if (next.availability) params.set("availability", next.availability);
    if (next.min) params.set("min", next.min);
    if (next.max) params.set("max", next.max);
    if (next.sort && next.sort !== "featured") params.set("sort", next.sort);
    if (next.page > 1) params.set("page", String(next.page));
    const query = params.toString();
    return query ? `/products?${query}` : "/products";
  }

  function navigate(changes: Partial<FilterState>) {
    startTransition(() => router.push(buildUrl(changes), { scroll: false }));
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ q: searchQuery.trim(), page: 1 });
  }

  function clearSearch() {
    setSearchQuery("");
    navigate({ q: "", page: 1 });
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ min: minPrice, max: maxPrice, page: 1 });
    setFiltersOpen(false);
  }

  function clearAllFilters() {
    setMinPrice("");
    setMaxPrice("");
    setSearchQuery("");
    setFiltersOpen(false);
    navigate({ category: "", q: "", availability: "", min: "", max: "", sort: "featured", page: 1 });
  }

  function openSheet(product: CatalogProduct, opener: HTMLElement) {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    openerRef.current = opener;
    setSheetClosing(false);
    setDragOffset(0);
    setAdded(false);
    const existing = items.find((item) => item.productId === product.id);
    const cap = product.remaining < 0 ? product.maxQty : Math.min(product.maxQty, product.remaining);
    setQuantity(Math.min(Math.max(product.minQty, existing?.qty ?? product.minQty), Math.max(1, cap)));
    setSheetProduct(product);
  }

  function closeSheet() {
    if (!sheetProduct || sheetClosing) return;
    setSheetClosing(true);
    setDragOffset(0);
    closeTimerRef.current = window.setTimeout(() => {
      setSheetProduct(null);
      setSheetClosing(false);
      openerRef.current?.focus();
    }, 240);
  }
  closeSheetRef.current = closeSheet;

  function onHandlePointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startY: event.clientY, startedAt: performance.now(), lastY: event.clientY, lastAt: performance.now() };
    setDragOffset(0);
  }

  function onHandlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const now = performance.now();
    setDragOffset(Math.max(0, event.clientY - drag.startY));
    drag.lastY = event.clientY;
    drag.lastAt = now;
  }

  function onHandlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const distance = Math.max(0, event.clientY - drag.startY);
    const elapsed = Math.max(1, performance.now() - drag.lastAt);
    const velocity = Math.max(0, event.clientY - drag.lastY) / elapsed;
    dragRef.current = null;
    if (distance > 115 || velocity > 0.75) closeSheet();
    else setDragOffset(0);
  }

  function addSelectedProduct() {
    if (!sheetProduct || sheetProduct.price <= 0 || sheetProduct.remaining === 0) return;
    const cap = sheetProduct.remaining < 0 ? sheetProduct.maxQty : Math.min(sheetProduct.maxQty, sheetProduct.remaining);
    if (cap < sheetProduct.minQty) return;
    const source = document.querySelector<HTMLElement>("[data-product-gallery] img");
    flyToCart(source, sheetProduct.imageUrl);
    add({
      productId: sheetProduct.id,
      slug: sheetProduct.slug,
      name: sheetProduct.name,
      price: sheetProduct.price,
      maxQty: cap,
      image: sheetProduct.imageUrl
    }, quantity);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  }

  /* افزودن سریع از دکمهٔ «+ افزودن» ردیف محصول: تصویر نان به سبد پرواز می‌کند */
  function quickAddRow(product: CatalogProduct, event: MouseEvent<HTMLButtonElement>) {
    const cap = product.remaining < 0 ? product.maxQty : Math.min(product.maxQty, product.remaining);
    if (product.price <= 0 || cap < product.minQty) {
      openSheet(product, event.currentTarget);
      return;
    }
    const source = event.currentTarget.closest("article")?.querySelector<HTMLElement>("img") ?? null;
    flyToCart(source, product.imageUrl);
    add({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      maxQty: cap,
      image: product.imageUrl
    }, product.minQty);
  }

  const activeProduct = sheetProduct;
  const hasActiveFilters = Boolean(filters.q || filters.category || filters.availability || filters.min || filters.max || filters.sort !== "featured");
  const activeCategory = filters.category || "";

  return (
    <div className={`${styles.catalogRoot} product-catalog-root`}>
      <div className={styles.pageShell}>
        <header className={styles.catalogHead}>
          <div>
            <p className={styles.eyebrow}>ویترین کامل نان تارت</p>
            <h1 className={styles.title}>نان‌های تارت</h1>
          </div>
          <p className={styles.count} aria-live="polite">
            {faNumber(totalCount)} نان
          </p>
        </header>

        <div className={styles.stickyTools}>
        <div className={styles.toolbar}>
          <form className={styles.searchPanel} onSubmit={submitSearch} role="search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.searchIcon}>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="جست‌وجوی نان یا دسته…"
              aria-label="جست‌وجوی نان"
            />
            {searchQuery && (
              <button type="button" className={styles.searchClear} onClick={clearSearch} aria-label="پاک کردن جست‌وجو">×</button>
            )}
          </form>
          <button
            type="button"
            className={`${styles.filterToggle} ${filtersOpen ? styles.filterToggleActive : ""}`}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-label="فیلتر و مرتب‌سازی نان‌ها"
            aria-expanded={filtersOpen}
            aria-controls="catalog-filters"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </svg>
            <span>فیلتر</span>
            {hasActiveFilters && <span className={styles.filterDot} aria-hidden="true" />}
          </button>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="دسته‌بندی نان‌ها">
          <button
            type="button"
            role="tab"
            aria-selected={!activeCategory}
            className={`${styles.tab} ${!activeCategory ? styles.tabActive : ""}`}
            onClick={() => navigate({ category: "", page: 1 })}
          >
            همه
          </button>
          {categories.map((category) => {
            const selected = activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`${styles.tab} ${selected ? styles.tabActive : ""}`}
                onClick={() => navigate({ category: selected ? "" : category.id, page: 1 })}
              >
                {category.name}
              </button>
            );
          })}
        </div>
        </div>

        {filtersOpen && (
          <form id="catalog-filters" className={styles.filterPanel} onSubmit={submitFilters}>
            <label className={styles.selectField}>
              <span>مرتب‌سازی</span>
              <select value={filters.sort} onChange={(event) => navigate({ sort: event.target.value, page: 1 })}>
                {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className={styles.selectField}>
              <span>موجودی</span>
              <select value={filters.availability} onChange={(event) => navigate({ availability: event.target.value, page: 1 })}>
                <option value="">همه</option>
                <option value="today">موجود امروز</option>
              </select>
            </label>
            <div className={styles.priceFilters}>
              <label><span className="sr-only">قیمت از</span><input type="number" min={0} inputMode="numeric" dir="ltr" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="قیمت از" /></label>
              <span aria-hidden="true">تا</span>
              <label><span className="sr-only">قیمت تا</span><input type="number" min={0} inputMode="numeric" dir="ltr" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="قیمت تا" /></label>
            </div>
            <div className={styles.filterActions}>
              <button className={styles.applyButton} type="submit">اعمال محدودهٔ قیمت</button>
              {hasActiveFilters && (
                <button type="button" className={styles.clearButton} onClick={clearAllFilters}>
                  پاک کردن فیلترها
                </button>
              )}
            </div>
          </form>
        )}

        <div id="product-grid" className={styles.productListRoot} aria-busy={isPending}>
          {isPending ? (
            <ProductSkeletons />
          ) : products.length ? (
            <div className={styles.productList}>
              {products.map((product) => {
                const out = !product.availableToday || product.remaining === 0;
                const stock = stockOf(product);
                return (
                  <article className={`${styles.productRow} scroll-reveal`} key={product.id}>
                    <div className={styles.productMedia}>
                      <button
                        type="button"
                        className={styles.imageButton}
                        onClick={(event) => openSheet(product, event.currentTarget)}
                        aria-label={`مشاهدهٔ ${product.name}`}
                      >
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.imageUrl}
                            srcSet={product.imageSrcSet ?? undefined}
                            sizes="(min-width: 768px) 140px, 108px"
                            alt={product.imageAlt}
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <span className={styles.imageFallback}>نان تارت</span>
                        )}
                      </button>
                    </div>
                    <div className={styles.productInfo}>
                      <h2><Link href={`/products/${product.slug}`}>{product.name}</Link></h2>
                      {product.description && <p className={styles.productDescription}>{product.description}</p>}
                      {(product.featured || product.isNew || product.isPopular) && (
                        <div className={styles.productTags}>
                          {product.featured && <span className={styles.tagFeatured}>پیشنهاد تارت</span>}
                          {product.isNew && <span>جدید</span>}
                          {product.isPopular && <span>پرطرفدار</span>}
                        </div>
                      )}
                    </div>
                    <div className={styles.productMeta}>
                      <span className={styles.packageLabel}>{packageLabel(product)}</span>
                      <strong className={styles.price}>{product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}</strong>
                      <span className={`${styles.stockText} ${styles[`stock_${stock.tone}`]}`}>{stock.text}</span>
                    </div>
                    <div className={styles.productAction}>
                      {out ? (
                        <NotifyMeButton
                          productId={product.id}
                          isSignedIn={isSignedIn}
                          initialWaiting={waitingSet.has(product.id)}
                          returnTo="/products"
                          className={styles.notifyWrap}
                        />
                      ) : product.price > 0 ? (
                        <button
                          type="button"
                          className={`${styles.addButton} motion-press`}
                          onClick={(event) => quickAddRow(product, event)}
                          aria-label={`افزودن ${product.name} به سبد`}
                        >
                          <span className={styles.addIcon} aria-hidden="true">+</span>
                          افزودن
                        </button>
                      ) : (
                        <a className={styles.addButton} href="tel:+985155253510">تماس</a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <HairlineFigure figure="terrain" label="جست‌وجوی بی‌نتیجه" intensity={0.55} />
              <h2>نانی با این مشخصات پیدا نشد</h2>
              <p>دسته یا فیلتر قیمت را عوض کنید تا انتخاب‌های بیشتری ببینید.</p>
              <button type="button" onClick={clearAllFilters}>پاک کردن فیلترها</button>
            </div>
          )}
        </div>

        {!isPending && pages > 1 && (
          <div className={styles.pagination}>
            {filters.page > 1 && <button type="button" onClick={() => navigate({ page: filters.page - 1 })}>قبلی</button>}
            <span>صفحهٔ {faNumber(filters.page)} از {faNumber(pages)}</span>
            {filters.page < pages && <button type="button" onClick={() => navigate({ page: filters.page + 1 })}>بعدی</button>}
          </div>
        )}
      </div>

      {activeProduct && (
        <div className={`${styles.sheetOverlay} ${sheetClosing ? styles.overlayClosing : ""}`} onClick={(event) => { if (event.target === event.currentTarget) closeSheet(); }}>
          <section
            className={`${styles.bottomSheet} ${sheetClosing ? styles.sheetClosing : ""}`}
            style={{ transform: `translate3d(0, ${dragOffset}px, 0)` }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-view-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.dragHandle} onPointerDown={onHandlePointerDown} onPointerMove={onHandlePointerMove} onPointerUp={onHandlePointerUp} onPointerCancel={onHandlePointerUp} aria-label="برای بستن، به پایین بکشید">
              <span />
            </div>
            <button ref={closeButtonRef} type="button" className={styles.sheetClose} onClick={closeSheet} aria-label="بستن پنجرهٔ محصول">×</button>
            <div className={styles.sheetContent}>
              <div className={styles.sheetProduct}>
                <div className={styles.sheetImage} data-product-gallery>
                  {activeProduct.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={activeProduct.imageUrl} srcSet={activeProduct.imageSrcSet ?? undefined} sizes="(min-width: 640px) 150px, 112px" alt={activeProduct.imageAlt} />
                  ) : <span className={styles.imageFallback}>نان تارت</span>}
                </div>
                <div className={styles.sheetDetails}>
                  <div className={styles.sheetBadgeRow}>
                    {activeProduct.categoryName && <span className={styles.sheetCategory}>{activeProduct.categoryName}</span>}
                    <FavoriteButton productId={activeProduct.id} isSignedIn={isSignedIn} initialFavorite={favoriteSet.has(activeProduct.id)} returnTo="/products" />
                  </div>
                  <h2 id="quick-view-title">{activeProduct.name}</h2>
                  {activeProduct.description && <p>{activeProduct.description}</p>}
                  <div className={styles.sheetFacts}>
                    <span><small>وزن / بسته</small><strong>{packageLabel(activeProduct)}</strong></span>
                    <span><small>وضعیت امروز</small><strong>{stockOf(activeProduct).text}</strong></span>
                    {activeProduct.healthId && (
                      <span><small>شناسهٔ بهداشتی</small><strong>{activeProduct.healthId}</strong></span>
                    )}
                  </div>
                </div>
              </div>
              <div className={styles.sheetOrderRow}>
                <div>
                  <small>قیمت هر بسته</small>
                  <strong className={styles.sheetPrice}>{activeProduct.price > 0 ? formatToman(activeProduct.price) : "قیمت روز تماس"}</strong>
                </div>
                {activeProduct.price > 0 && (
                  <div className={styles.quantityPicker} aria-label="انتخاب تعداد">
                    <button type="button" onClick={() => setQuantity((value) => Math.max(activeProduct.minQty, value - 1))} disabled={quantity <= activeProduct.minQty} aria-label="یک عدد کمتر">−</button>
                    <span aria-live="polite">{faNumber(quantity)}</span>
                    <button type="button" onClick={() => setQuantity((value) => Math.min(activeProduct.remaining < 0 ? activeProduct.maxQty : Math.min(activeProduct.maxQty, activeProduct.remaining), value + 1))} disabled={quantity >= (activeProduct.remaining < 0 ? activeProduct.maxQty : Math.min(activeProduct.maxQty, activeProduct.remaining))} aria-label="یک عدد بیشتر">+</button>
                  </div>
                )}
              </div>
              {added && <p className={styles.addedMessage} role="status">به سبد خرید اضافه شد</p>}
              <div className={styles.sheetActions}>
                {activeProduct.price > 0 ? (
                  <button type="button" className={`${styles.sheetAddButton} motion-press`} onClick={addSelectedProduct} disabled={activeProduct.remaining === 0 || (activeProduct.remaining > 0 && activeProduct.remaining < activeProduct.minQty)}>
                    {activeProduct.remaining === 0 ? "امروز ناموجود است" : added ? "به سبد اضافه شد" : `افزودن ${faNumber(quantity)} بسته به سبد`}
                  </button>
                ) : <a className={styles.sheetAddButton} href="tel:+985155253510">تماس برای قیمت روز</a>}
                <Link href={`/products/${activeProduct.slug}`} className={styles.detailsLink}>جزئیات محصول</Link>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
