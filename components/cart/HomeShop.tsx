"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { faNumber, formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";
import { shopHomeCopy } from "@/lib/shop-content";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { useCart } from "@/components/cart/CartProvider";
import styles from "./HomeShop.module.css";

export interface HomeProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  availableToday: boolean;
  remaining: number;
  minQty: number;
  maxQty: number;
  isFeatured: boolean;
  isNew: boolean;
  isPopular: boolean;
  imageUrl: string | null;
  imageAlt: string;
}

type StockTone = "in" | "low" | "out";

function normalizeSearch(value: string): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
}

function stockLabel(product: HomeProduct): { tone: StockTone; text: string } {
  if (!product.availableToday || product.remaining === 0) {
    return { tone: "out", text: shopHomeCopy.outToday };
  }
  if (product.remaining > 0 && product.remaining <= 5) {
    return { tone: "low", text: `${shopHomeCopy.lowTodayPrefix} ${faNumber(product.remaining)} ${shopHomeCopy.lowTodaySuffix}` };
  }
  return { tone: "in", text: shopHomeCopy.availableToday };
}

function HomeProductCard({ product }: { product: HomeProduct }) {
  const stock = stockLabel(product);
  const href = `/products/${product.slug}`;
  return (
    <article className={styles.productCard}>
      <Link href={href} className={styles.productLink} aria-label={`مشاهدهٔ ${product.name}`}>
        <span className={styles.productMedia}>
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              srcSet={breadSrcSet(product.imageUrl)}
              sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 44vw"
              alt={product.imageAlt}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className={styles.imageFallback}>TART BREAD</span>
          )}
        </span>
        <h3 className={styles.productName}>{product.name}</h3>
      </Link>
      <div className={styles.productBottom}>
        <p className={styles.priceRow}>
          {product.price > 0 ? (
            <>
              <strong className={styles.price}>{formatToman(product.price, false)}</strong>
              <span className={styles.currency}>{shopHomeCopy.currency}</span>
            </>
          ) : (
            <strong className={styles.priceCall}>{shopHomeCopy.priceByCall}</strong>
          )}
        </p>
        <span className={`${styles.stockChip} ${styles[`stock_${stock.tone}`]}`}>{stock.text}</span>
        <div className={styles.addWrap}>
          <AddToCartButton
            productId={product.id}
            slug={product.slug}
            name={product.name}
            price={product.price}
            image={product.imageUrl}
            minQty={product.minQty}
            maxQty={product.maxQty}
            remaining={product.remaining}
            hasPrice={product.price > 0}
          />
        </div>
      </div>
    </article>
  );
}

function ProductScroller({ title, products }: { title: string; products: HomeProduct[] }) {
  const headingId = `home-row-${title.replace(/\s+/g, "-")}`;
  return (
    <section className={styles.rowSection} aria-labelledby={headingId}>
      <div className={styles.rowHeader}>
        <h2 id={headingId}>{title}</h2>
      </div>
      <div className={styles.scroller} role="group" aria-label={title} tabIndex={0}>
        {products.map((product) => (
          <div className={`${styles.scrollItem} scroll-reveal`} key={product.id}>
            <HomeProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomeShop({
  products,
  previousOrderIds,
  showMissingConfig,
  showLoadError
}: {
  products: HomeProduct[];
  previousOrderIds: string[];
  showMissingConfig: boolean;
  showLoadError: boolean;
}) {
  const { items: cartItems, count, ready } = useCart();
  const [search, setSearch] = useState("");
  const [headerOffset, setHeaderOffset] = useState(0);

  useEffect(() => {
    const header = document.getElementById("store-header");
    if (!header) return;
    const update = () => setHeaderOffset(Math.ceil(header.getBoundingClientRect().height));
    update();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(header);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const productById = new Map(products.map((product) => [product.id, product]));
  const cartIds = cartItems.map((item) => item.productId);
  const previousIds = cartIds.length ? cartIds : previousOrderIds;
  const seen = new Set<string>();
  const previousProducts = previousIds.flatMap((id) => {
    if (seen.has(id)) return [];
    seen.add(id);
    const product = productById.get(id);
    if (product) return [product];
    const cartItem = cartItems.find((item) => item.productId === id);
    if (!cartItem) return [];
    return [
      {
        id: cartItem.productId,
        name: cartItem.name,
        slug: cartItem.slug,
        price: cartItem.price,
        availableToday: true,
        remaining: cartItem.remaining ?? -1,
        minQty: 1,
        maxQty: cartItem.maxQty,
        isFeatured: false,
        isNew: false,
        isPopular: false,
        imageUrl: cartItem.image ?? null,
        imageAlt: cartItem.name
      } satisfies HomeProduct
    ];
  });
  const previousSet = new Set(previousProducts.map((product) => product.id));
  const suggestedProducts = products.filter((product) => !previousSet.has(product.id)).slice(0, 8);

  const needle = normalizeSearch(search);
  const searching = needle.length > 0;
  const visibleProducts = searching
    ? products.filter((product) => normalizeSearch(product.name).includes(needle))
    : products;

  function clearSearch() {
    setSearch("");
    document.getElementById("home-search")?.focus();
  }

  return (
    <div className={styles.homeRoot}>
      <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-5">
        <h1 className="text-lg font-extrabold sm:text-xl">{shopHomeCopy.title}</h1>
      </div>

      <div className={styles.searchSticky} style={{ top: headerOffset }}>
        <div className="mx-auto max-w-6xl px-4 sm:px-5">
          <form action="/products" method="get" role="search" className={styles.searchBar}>
            <label htmlFor="home-search" className="sr-only">{shopHomeCopy.searchLabel}</label>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              id="home-search"
              name="q"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={shopHomeCopy.searchPlaceholder}
              autoComplete="off"
              enterKeyHint="search"
              className={styles.searchInput}
            />
            {search && (
              <button type="button" onClick={clearSearch} aria-label={shopHomeCopy.searchClear} className={styles.searchClear}>
                ×
              </button>
            )}
            <button type="submit" className={styles.searchSubmit}>{shopHomeCopy.searchSubmit}</button>
          </form>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-2 pt-3 sm:px-5">
        {showMissingConfig && (
          <p role="status" className="mb-3 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
            {shopHomeCopy.missingConfig}
          </p>
        )}
        {showLoadError && (
          <p role="alert" className="mb-3 rounded-2xl border border-dashed border-tart-red/30 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
            {shopHomeCopy.loadError}
          </p>
        )}

        {!searching && (previousProducts.length > 0 || suggestedProducts.length > 0) && (
          <div className={styles.rows}>
            {previousProducts.length > 0 && <ProductScroller title={shopHomeCopy.continueTitle} products={previousProducts} />}
            {suggestedProducts.length > 0 && <ProductScroller title={shopHomeCopy.suggestTitle} products={suggestedProducts} />}
          </div>
        )}

        <div className={styles.gridHeading}>
          <h2 id="home-products-title">{searching ? shopHomeCopy.resultsTitle : shopHomeCopy.allTitle}</h2>
          {searching ? (
            <button type="button" onClick={clearSearch} className={styles.headingLink}>{shopHomeCopy.searchClear}</button>
          ) : (
            <Link href="/products" className={styles.headingLink}>{shopHomeCopy.allLink}</Link>
          )}
        </div>

        {visibleProducts.length === 0 ? (
          <div id="home-products" className={styles.emptyState}>
            <span className={styles.emptyMark} aria-hidden="true">⌕</span>
            <p>{searching ? shopHomeCopy.searchEmpty : shopHomeCopy.empty}</p>
            {searching && (
              <button type="button" onClick={clearSearch} className={styles.emptyButton}>{shopHomeCopy.searchClear}</button>
            )}
          </div>
        ) : (
          <div id="home-products" className={styles.productGrid} aria-labelledby="home-products-title">
            {visibleProducts.map((product) => (
              <div className={`${styles.gridItem} scroll-reveal`} key={product.id}>
                <HomeProductCard product={product} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.stickyBar} role="region" aria-label={shopHomeCopy.cartRegion}>
        <Link href="/cart" data-view-transition="product-cart" className={styles.cartButton}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 4h2l2 11h11l3-8H6" />
            <circle cx="9" cy="19" r="1.4" />
            <circle cx="18" cy="19" r="1.4" />
          </svg>
          <span>{shopHomeCopy.cartLabel}</span>
          <span className={styles.cartCount} aria-live="polite">{ready ? faNumber(count) : "۰"}</span>
        </Link>
        {ready && count > 0 ? (
          <Link href="/checkout" className={styles.primaryCta}>{shopHomeCopy.ctaCheckout}</Link>
        ) : (
          <button
            type="button"
            className={styles.primaryCta}
            onClick={() => {
              document.getElementById("home-products")?.scrollIntoView({ behavior: "smooth", block: "start" });
              document.getElementById("home-search")?.focus({ preventScroll: true });
            }}
          >
            {shopHomeCopy.ctaBrowse}
          </button>
        )}
      </div>
    </div>
  );
}
