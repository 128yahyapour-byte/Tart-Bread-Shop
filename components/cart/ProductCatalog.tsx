"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent, type PointerEvent } from "react";
import { formatToman, faNumber } from "@/lib/money";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";
import { useCart } from "@/components/cart/CartProvider";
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

type CategoryGroup = {
  key: string;
  id: string | null;
  name: string;
  products: CatalogProduct[];
};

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
  const { add, count, items } = useCart();
  const [isPending, startTransition] = useTransition();
  const [minPrice, setMinPrice] = useState(filters.min);
  const [maxPrice, setMaxPrice] = useState(filters.max);
  const [searchQuery, setSearchQuery] = useState(filters.q);
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.q));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(filters.category || categories[0]?.id || "");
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
    if (filters.q) setSearchOpen(true);
  }, [filters.min, filters.max, filters.q]);

  const groups = useMemo<CategoryGroup[]>(() => {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const map = new Map<string, CategoryGroup>();
    for (const product of products) {
      const key = product.categoryId ?? "other";
      const existing = map.get(key);
      if (existing) {
        existing.products.push(product);
        continue;
      }
      map.set(key, {
        key,
        id: product.categoryId,
        name: (product.categoryId && categoryNames.get(product.categoryId)) || product.categoryName || "سایر نان‌ها",
        products: [product]
      });
    }
    const categoryOrder = new Map(categories.map((category, index) => [category.id, index]));
    return [...map.values()].sort((a, b) => {
      const orderA = a.id && categoryOrder.has(a.id) ? Number(categoryOrder.get(a.id)) : 999;
      const orderB = b.id && categoryOrder.has(b.id) ? Number(categoryOrder.get(b.id)) : 999;
      return orderA - orderB;
    });
  }, [categories, products]);

  useEffect(() => {
    if (filters.category) {
      setActiveTab(filters.category);
      return;
    }
    setActiveTab((current) => {
      if (current && groups.some((group) => group.id === current)) return current;
      return groups[0]?.id ?? categories[0]?.id ?? "";
    });
  }, [categories, filters.category, groups]);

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

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ min: minPrice, max: maxPrice, page: 1 });
    setFiltersOpen(false);
  }

  function selectCategory(category: CatalogCategory) {
    setActiveTab(category.id);
    const target = groups.find((group) => group.id === category.id);
    if (!filters.category && target) {
      document.getElementById(`category-${target.key}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (filters.category === category.id) {
      navigate({ category: "", page: 1 });
      return;
    }
    navigate({ category: category.id, page: 1 });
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

  const activeProduct = sheetProduct;
  const stockLabel = (product: CatalogProduct) => {
    if (!product.availableToday || product.remaining === 0) return { text: "ناموجود امروز", tone: "out" };
    if (product.remaining > 0 && product.remaining <= 5) return { text: `فقط ${faNumber(product.remaining)} عدد`, tone: "low" };
    return { text: "موجود امروز", tone: "in" };
  };
  const hasActiveFilters = Boolean(filters.q || filters.category || filters.availability || filters.min || filters.max || filters.sort !== "featured");
  const orderedCategories = categories;

  return (
    <div className={`${styles.catalogRoot} product-catalog-root`}>
      <div className={styles.pageShell}>
        <div className={styles.topBar}>
          <div className={styles.topActions}>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.menuButton}`}
              onClick={() => setFiltersOpen((open) => !open)}
              aria-label="فیلتر و مرتب‌سازی نان‌ها"
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
                <circle cx="7" cy="6" r="1" fill="currentColor" stroke="none" />
                <circle cx="7" cy="12" r="1" fill="currentColor" stroke="none" />
                <circle cx="7" cy="18" r="1" fill="currentColor" stroke="none" />
              </svg>
              {hasActiveFilters && <span className={styles.filterDot} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setSearchOpen((open) => !open)}
              aria-label="جست‌وجوی نان"
              aria-expanded={searchOpen}
              aria-controls="catalog-search"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </button>
          </div>
          <div className={styles.tabs} role="tablist" aria-label="دسته‌بندی نان‌ها">
            {orderedCategories.map((category) => {
              const selected = activeTab === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`${styles.tab} ${selected ? styles.tabActive : ""}`}
                  onClick={() => selectCategory(category)}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </div>

        {(searchOpen || filters.q) && (
          <form id="catalog-search" className={styles.searchPanel} onSubmit={submitSearch} role="search">
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="جست‌وجوی نان…"
              aria-label="جست‌وجوی نان"
            />
            <button type="submit" className={styles.searchSubmit}>جست‌وجو</button>
            {filters.q && (
              <button
                type="button"
                className={styles.clearButton}
                onClick={() => {
                  setSearchQuery("");
                  navigate({ q: "", page: 1 });
                  setSearchOpen(false);
                }}
              >
                پاک کردن
              </button>
            )}
          </form>
        )}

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
              <button className={styles.applyButton} type="submit">اعمال فیلتر</button>
              {hasActiveFilters && (
                <button
                  type="button"
                  className={styles.clearButton}
                  onClick={() => {
                    setMinPrice("");
                    setMaxPrice("");
                    setSearchQuery("");
                    setFiltersOpen(false);
                    navigate({ category: "", q: "", availability: "", min: "", max: "", sort: "featured", page: 1 });
                  }}
                >
                  پاک کردن فیلترها
                </button>
              )}
            </div>
          </form>
        )}

        <h1 className="sr-only">نان‌های تارت</h1>

        <div id="product-grid" className={styles.productListRoot} aria-busy={isPending}>
          {isPending ? (
            <ProductSkeletons />
          ) : products.length ? (
            groups.map((group) => (
              <section
                key={group.key}
                id={`category-${group.key}`}
                className={styles.categorySection}
                aria-labelledby={`category-title-${group.key}`}
              >
                <h2 id={`category-title-${group.key}`} className={styles.categoryTitle}>{group.name}</h2>
                <div className={styles.productList}>
                  {group.products.map((product) => {
                    const out = !product.availableToday || product.remaining === 0;
                    return (
                      <article className={styles.productRow} key={product.id}>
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
                          <h3><Link href={`/products/${product.slug}`}>{product.name}</Link></h3>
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
                              className={styles.addButton}
                              onClick={(event) => openSheet(product, event.currentTarget)}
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
              </section>
            ))
          ) : (
            <div className={styles.emptyState}>
              <HairlineFigure figure="terrain" label="جست‌وجوی بی‌نتیجه" intensity={0.55} />
              <h3>نانی با این مشخصات پیدا نشد</h3>
              <p>دسته یا فیلتر قیمت را عوض کنید تا انتخاب‌های بیشتری ببینید.</p>
              <button
                type="button"
                onClick={() => {
                  setMinPrice("");
                  setMaxPrice("");
                  setSearchQuery("");
                  navigate({ category: "", q: "", min: "", max: "", availability: "", sort: "featured", page: 1 });
                }}
              >
                پاک کردن فیلترها
              </button>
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
        {!isPending && totalCount > 0 && (
          <p className={styles.resultsCount}>{faNumber(totalCount)} نان</p>
        )}
      </div>

      <div className={styles.stickyBar} role="region" aria-label="سبد و ادامهٔ سفارش">
        <Link href="/cart" data-view-transition="product-cart" className={styles.cartButton}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 4h2l2 11h11l3-8H6" /><circle cx="9" cy="19" r="1.4" /><circle cx="18" cy="19" r="1.4" /></svg>
          <span>سبد خرید</span>
          <span className={styles.cartCount} aria-live="polite">{faNumber(count)}</span>
        </Link>
        {count > 0 ? (
          <Link href="/checkout" className={styles.continueButton}>پرداخت</Link>
        ) : (
          <button type="button" className={styles.continueButton} onClick={() => document.getElementById("product-grid")?.scrollIntoView({ behavior: "smooth", block: "start" })}>ادامه خرید</button>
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
                <div className={styles.sheetImage}>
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
                    <span><small>وضعیت امروز</small><strong>{stockLabel(activeProduct).text}</strong></span>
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
