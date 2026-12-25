"use client";

import Link from "next/link";
import { faNumber, formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";
import { shopHomeCopy } from "@/lib/shop-content";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { useCart } from "@/components/cart/CartProvider";
import HairlineFigure from "@/components/system/HairlineFigure";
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

function stockLabel(product: HomeProduct): { tone: StockTone; text: string } {
  if (!product.availableToday || product.remaining === 0) {
    return { tone: "out", text: shopHomeCopy.outToday };
  }
  if (product.remaining > 0 && product.remaining <= 5) {
    return { tone: "low", text: `${shopHomeCopy.lowTodayPrefix} ${faNumber(product.remaining)} ${shopHomeCopy.lowTodaySuffix}` };
  }
  return { tone: "in", text: shopHomeCopy.availableToday };
}

function HomeProductRow({ product }: { product: HomeProduct }) {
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
              sizes="80px"
              alt={product.imageAlt}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className={styles.imageFallback}>نان تارت</span>
          )}
        </span>
        <span className={styles.productInfo}>
          <h3 className={styles.productName}>{product.name}</h3>
          <span className={styles.priceRow}>
            {product.price > 0 ? (
              <>
                <strong className={styles.price}>{formatToman(product.price, false)}</strong>
                <span className={styles.currency}>{shopHomeCopy.currency}</span>
              </>
            ) : (
              <strong className={styles.priceCall}>{shopHomeCopy.priceByCall}</strong>
            )}
          </span>
          <span className={`${styles.stockChip} ${styles[`stock_${stock.tone}`]}`}>{stock.text}</span>
        </span>
      </Link>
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
    </article>
  );
}

export default function HomeShop({
  products,
  showMissingConfig,
  showLoadError
}: {
  products: HomeProduct[];
  showMissingConfig: boolean;
  showLoadError: boolean;
}) {
  const { count, ready } = useCart();

  const visibleProducts = products;

  return (
    <div id="products" className={`${styles.homeRoot} home-shop-root scroll-mt-32`}>
      <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-5">
        <div className={styles.sectionTop}>
          <div>
            <p className={styles.sectionEyebrow}>ویترین امروز</p>
            <h2 className={styles.sectionTitle}>{shopHomeCopy.title}</h2>
            <p className={styles.sectionHint}>موجودی و قیمت هر نان، همان لحظه از تنور تارت</p>
          </div>
          <Link href="/products" className={styles.headingLink}>{shopHomeCopy.allLink} ←</Link>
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

        {visibleProducts.length === 0 ? (
          <div id="home-products" className={styles.emptyState}>
            <HairlineFigure figure="terrain" label="قفسه‌های خالی نان" intensity={0.55} />
            <p>{shopHomeCopy.empty}</p>
          </div>
        ) : (
          <div id="home-products" className={styles.productList} aria-label={shopHomeCopy.title}>
            {visibleProducts.map((product) => (
              <div className={`${styles.listItem} scroll-reveal`} key={product.id}>
                <HomeProductRow product={product} />
              </div>
            ))}
          </div>
        )}
      </div>

      {ready && count > 0 && (
        <div className={styles.stickyBar} role="region" aria-label={shopHomeCopy.cartRegion}>
          <Link href="/cart" data-view-transition="product-cart" className={styles.cartButton}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 4h2l2 11h11l3-8H6" />
              <circle cx="9" cy="19" r="1.4" />
              <circle cx="18" cy="19" r="1.4" />
            </svg>
            <span>{shopHomeCopy.cartLabel}</span>
            <span className={styles.cartCount} aria-live="polite">{faNumber(count)}</span>
          </Link>
          <Link href="/checkout" className={styles.primaryCta}>{shopHomeCopy.ctaCheckout}</Link>
        </div>
      )}
    </div>
  );
}
