"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type PointerEvent } from "react";
import { formatToman, faNumber } from "@/lib/money";
import FavoriteButton from "@/components/cart/FavoriteButton";
import NotifyMeButton from "@/components/cart/NotifyMeButton";
import { useCart } from "@/components/cart/CartProvider";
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

const sortOptions = [
  ["featured", "پیشنهاد تارت"],
  ["new", "تازه‌ترین"],
  ["popular", "پرطرفدارترین"],
  ["price_asc", "ارزان‌ترین"],
  ["price_desc", "گران‌ترین"]
] as const;

function ProductSkeletons() {
  return (
    <div className={styles.skeletonGrid} aria-label="در حال بارگذاری محصولات" aria-live="polite">
      {Array.from({ length: 8 }, (_, index) => (
        <div className={styles.skeletonCard} key={index} aria-hidden="true">
          <div className={`${styles.skeletonBlock} ${styles.skeletonImage}`} />
          <div className={`${styles.skeletonBlock} ${styles.skeletonLine}`} />
          <div className={`${styles.skeletonBlock} ${styles.skeletonShortLine}`} />
          <div className={`${styles.skeletonBlock} ${styles.skeletonButton}`} />
        </div>
      ))}
    </div>
  );
}

export default function ProductCatalog({
  products,
  categories,
  featuredProduct,
  filters,
  totalCount,
  pages,
  isSignedIn,
  favoriteIds,
  waitingIds
}: {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  featuredProduct: CatalogProduct | null;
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
  }, [filters.min, filters.max]);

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

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ min: minPrice, max: maxPrice, page: 1 });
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

  return (
    <div className={`${styles.catalogRoot} product-catalog-root`}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-10">
        <div className={styles.pageHeading}>
          <div>
            <p className="text-xs font-bold text-tart-red-dark">فروشگاه نان تارت</p>
            <h1 className="mt-1 text-[clamp(1.875rem,4.6vw,2.25rem)] font-extrabold">نان تازه، انتخاب شما</h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">دسته‌تان را انتخاب کنید و موجودی امروز را ببینید.</p>
          </div>
        </div>

        <section className={styles.bento} aria-label="پیشنهاد و دسته‌بندی نان‌ها">
          {featuredProduct ? (
            <button type="button" className={styles.featureTile} onClick={(event) => openSheet(featuredProduct, event.currentTarget)}>
              <span className={styles.featureCopy}>
                <span className={styles.featureEyebrow}>پیشنهاد تارت</span>
                <strong>{featuredProduct.name}</strong>
                <span className={styles.featurePrice}>{featuredProduct.price > 0 ? formatToman(featuredProduct.price, false) : "قیمت روز تماس"}</span>
                <span className={styles.featureLink}>مشاهده و انتخاب</span>
              </span>
              {featuredProduct.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={featuredProduct.imageUrl} srcSet={featuredProduct.imageSrcSet ?? undefined} sizes="(min-width: 640px) 36vw, 44vw" alt={featuredProduct.imageAlt} className={styles.featureImage} />
              ) : <span className={styles.featureMark} aria-hidden="true">نان تارت</span>}
            </button>
          ) : (
            <div className={`${styles.featureTile} ${styles.featureFallback}`}>
              <strong>هر روز، نان تازه</strong>
              <span>انتخابی ساده از تنور نان تارت</span>
            </div>
          )}
          {categories.slice(0, 7).map((category, index) => (
            <button
              key={category.id}
              type="button"
              data-tone={index % 4}
              className={`${styles.categoryTile} ${filters.category === category.id ? styles.categoryTileActive : ""}`}
              onClick={() => navigate({ category: filters.category === category.id ? "" : category.id, page: 1 })}
              aria-pressed={filters.category === category.id}
            >
              <span className={styles.categoryMark} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12c0-3.3 3.6-6 8-6s8 2.7 8 6c0 1.6-.9 3-2.4 3.9-.9.5-1.4 1.3-1.6 2.1H9.9c-.1-.8-.7-1.6-1.6-2.1C6.9 15 4 13.6 4 12Z" />
                  <path d="M9 9.5c1.4-1.4 5-1.9 6.6-.6" />
                </svg>
              </span>
              <span>{category.name}</span>
            </button>
          ))}
        </section>

        {filters.category && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs text-tart-muted">دستهٔ فعال:</span>
            <button
              type="button"
              onClick={() => navigate({ category: "", page: 1 })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-tart-red bg-tart-red/8 px-3.5 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/15"
            >
              {categories.find((category) => category.id === filters.category)?.name}
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )}

        <form className={styles.filters} onSubmit={submitFilters}>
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
          <button className={styles.applyButton} type="submit">اعمال فیلتر</button>
        </form>

        <div className={styles.listHeading}>
          <h2 id="product-grid-title">همهٔ نان‌ها</h2>
          <span>{faNumber(totalCount)} نتیجه · صفحهٔ {faNumber(filters.page)} از {faNumber(pages)}</span>
        </div>

        <div id="product-grid" className={styles.productGrid} aria-labelledby="product-grid-title" aria-busy={isPending}>
          {isPending ? <ProductSkeletons /> : products.length ? products.map((product) => {
            const stock = stockLabel(product);
            return (
              <div className={`${styles.cardContainer} scroll-reveal`} key={product.id}>
              <article className={styles.productCard}>
                <div className={styles.productMedia}>
                  <button type="button" className={styles.quickImage} onClick={(event) => openSheet(product, event.currentTarget)} aria-label={`مشاهدهٔ سریع ${product.name}`}>
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.imageUrl} srcSet={product.imageSrcSet ?? undefined} sizes="(min-width: 900px) 25vw, (min-width: 640px) 50vw, 100vw" alt={product.imageAlt} loading="lazy" decoding="async" />
                    ) : <span className={styles.imageFallback}>نان تارت</span>}
                  </button>
                  <FavoriteButton productId={product.id} isSignedIn={isSignedIn} initialFavorite={favoriteSet.has(product.id)} returnTo="/products" className="absolute left-3 top-3 z-10" />
                  <span className={`${styles.stockChip} ${styles[`stock_${stock.tone}`]}`}>{stock.text}</span>
                </div>
                <div className={styles.productInfo}>
                  <div className={styles.productTags}>
                    {product.categoryName && <span>{product.categoryName}</span>}
                    {product.featured && <span className={styles.featureTag}>پیشنهاد تارت</span>}
                    {product.isNew && <span>جدید</span>}
                    {product.isPopular && <span>محبوب</span>}
                    {product.healthId && <span title="شناسهٔ بهداشتی محصول">شناسهٔ بهداشتی {product.healthId.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)])}</span>}
                  </div>
                  <h3><Link href={`/products/${product.slug}`}>{product.name}</Link></h3>
                  {product.description && <p className={styles.productDescription}>{product.description}</p>}
                  <div className={styles.weightPrice}>
                    <span>{product.weightGrams ? `${faNumber(product.weightGrams)} گرم` : product.piecesCount ? `بستهٔ ${faNumber(product.piecesCount)} عددی` : "وزن بسته"}</span>
                    <strong>{product.price > 0 ? formatToman(product.price, false) : "قیمت روز"}</strong>
                  </div>
                  <button type="button" className={styles.quickButton} onClick={(event) => openSheet(product, event.currentTarget)}>
                    {product.price > 0 ? "انتخاب وزن و تعداد" : "مشاهدهٔ سریع"}
                  </button>
                  {product.remaining === 0 && (
                    <NotifyMeButton productId={product.id} isSignedIn={isSignedIn} initialWaiting={waitingSet.has(product.id)} returnTo="/products" className={styles.notifyButton} />
                  )}
                </div>
              </article>
              </div>
            );
          }) : (
            <div className={styles.emptyState}>
              <span className={styles.emptyMark} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12c0-3.3 3.6-6 8-6s8 2.7 8 6c0 1.6-.9 3-2.4 3.9-.9.5-1.4 1.3-1.6 2.1H9.9c-.1-.8-.7-1.6-1.6-2.1C6.9 15 4 13.6 4 12Z" />
                  <path d="M9 9.5c1.4-1.4 5-1.9 6.6-.6" />
                </svg>
              </span>
              <h3>نانی با این مشخصات پیدا نشد</h3>
              <p>دسته یا فیلتر قیمت را عوض کنید تا انتخاب‌های بیشتری ببینید.</p>
              <button type="button" onClick={() => { setSearch(""); setMinPrice(""); setMaxPrice(""); navigate({ category: "", q: "", min: "", max: "", availability: "", page: 1 }); }}>پاک کردن فیلترها</button>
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
                  {activeProduct.categoryName && <span className={styles.sheetCategory}>{activeProduct.categoryName}</span>}
                  <h2 id="quick-view-title">{activeProduct.name}</h2>
                  {activeProduct.description && <p>{activeProduct.description}</p>}
                  <div className={styles.sheetFacts}>
                    <span><small>وزن</small><strong>{activeProduct.weightGrams ? `${faNumber(activeProduct.weightGrams)} گرم` : activeProduct.piecesCount ? `بستهٔ ${faNumber(activeProduct.piecesCount)} عددی` : "ثبت نشده"}</strong></span>
                    <span><small>وضعیت امروز</small><strong>{stockLabel(activeProduct).text}</strong></span>
                  </div>
                </div>
              </div>
              <div className={styles.sheetOrderRow}>
                <div>
                  <small>قیمت هر بسته</small>
                  <strong className={styles.sheetPrice}>{activeProduct.price > 0 ? formatToman(activeProduct.price) : "قیمت روز · تماس"}</strong>
                </div>
                {activeProduct.price > 0 && (
                  <div className={styles.quantityPicker} aria-label="انتخاب تعداد">
                    <button type="button" onClick={() => setQuantity((value) => Math.max(activeProduct.minQty, value - 1))} disabled={quantity <= activeProduct.minQty} aria-label="یک عدد کمتر">−</button>
                    <span aria-live="polite">{faNumber(quantity)}</span>
                    <button type="button" onClick={() => setQuantity((value) => Math.min(activeProduct.remaining < 0 ? activeProduct.maxQty : Math.min(activeProduct.maxQty, activeProduct.remaining), value + 1))} disabled={quantity >= (activeProduct.remaining < 0 ? activeProduct.maxQty : Math.min(activeProduct.maxQty, activeProduct.remaining))} aria-label="یک عدد بیشتر">+</button>
                  </div>
                )}
              </div>
              {added && <p className={styles.addedMessage} role="status">به سبد خرید اضافه شد.</p>}
              <div className={styles.sheetActions}>
                {activeProduct.price > 0 ? (
                  <button type="button" className={`${styles.sheetAddButton} motion-press`} onClick={addSelectedProduct} disabled={activeProduct.remaining === 0 || (activeProduct.remaining > 0 && activeProduct.remaining < activeProduct.minQty)}>
                    {activeProduct.remaining === 0 ? "امروز ناموجود است" : added ? "به سبد اضافه شد ✓" : `افزودن ${faNumber(quantity)} بسته به سبد`}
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
