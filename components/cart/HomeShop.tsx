"use client";

import { useMemo, useState, type MouseEvent } from "react";
import Link from "next/link";
import { faNumber, formatToman } from "@/lib/money";
import { breadSrcSet } from "@/lib/images";
import { shopHomeCopy } from "@/lib/shop-content";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { useCart } from "@/components/cart/CartProvider";
import { flyToCart } from "@/components/cart/flyToCart";
import HairlineFigure from "@/components/system/HairlineFigure";
import styles from "./HomeShop.module.css";

export interface HomeProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  availableToday: boolean;
  remaining: number;
  minQty: number;
  maxQty: number;
  isFeatured: boolean;
  isNew: boolean;
  isPopular: boolean;
  categoryId: string | null;
  categoryName: string | null;
  imageUrl: string | null;
  imageAlt: string;
}

type HomeCategory = { id: string; name: string; slug: string };
type StockTone = "in" | "low" | "out";

/** یکدست‌سازی جست‌وجوی فارسی: ی/ك عربی و نیم‌فاصله */
function normalizeSearch(value: string): string {
  return value
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

function HomeProductRow({ product }: { product: HomeProduct }) {
  const stock = stockLabel(product);
  const href = `/products/${product.slug}`;
  const badge = product.isFeatured ? "ویژهٔ تارت" : product.isNew ? "تازه" : product.isPopular ? "محبوب" : null;
  const { add } = useCart();
  const canQuickAdd = product.price > 0 && product.availableToday && product.remaining !== 0 && (product.remaining < 0 || product.remaining >= product.minQty);

  /* کلیک روی تصویر نان: افزودن سریع به سبد با انیمیشن پرواز تصویر به داخل سبد */
  function quickAdd(event: MouseEvent<HTMLButtonElement>) {
    if (!canQuickAdd) return;
    const source = event.currentTarget.querySelector("img");
    flyToCart(source, product.imageUrl);
    add(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        maxQty: Math.max(1, Math.min(product.maxQty, product.remaining < 0 ? product.maxQty : product.remaining)),
        image: product.imageUrl
      },
      product.minQty
    );
  }

  const media = (
    <>
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.imageUrl}
          srcSet={breadSrcSet(product.imageUrl)}
          sizes="96px"
          alt={product.imageAlt}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className={styles.imageFallback}>نان تارت</span>
      )}
      {badge && <span className={styles.mediaBadge}>{badge}</span>}
    </>
  );

  return (
    <article className={styles.productCard}>
      <div className={styles.productRowTop}>
        {canQuickAdd ? (
          <button
            type="button"
            onClick={quickAdd}
            className={`${styles.productMedia} ${styles.mediaQuickAdd}`}
            aria-label={`افزودن سریع ${product.name} به سبد`}
          >
            {media}
            <span className={styles.mediaPlus} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </button>
        ) : (
          <Link href={href} className={styles.productMedia} aria-label={`مشاهدهٔ ${product.name}`}>
            {media}
          </Link>
        )}
        <div className={styles.productInfo}>
          {product.categoryName && <span className={styles.categoryChip}>{product.categoryName}</span>}
          <h2 className={styles.productName}>
            <Link href={href} className={styles.productNameLink}>{product.name}</Link>
          </h2>
          {product.description && <span className={styles.productDescription}>{product.description}</span>}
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
        </div>
      </div>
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
  categories,
  showMissingConfig,
  showLoadError
}: {
  products: HomeProduct[];
  categories: HomeCategory[];
  showMissingConfig: boolean;
  showLoadError: boolean;
}) {
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  /* فقط دسته‌هایی که نانی در این منو دارند، با ترتیب تعریف‌شده در فروشگاه */
  const menuCategories = useMemo(() => {
    const present = new Set(products.map((product) => product.categoryId).filter(Boolean) as string[]);
    return categories.filter((category) => present.has(category.id));
  }, [categories, products]);

  const normalizedQuery = normalizeSearch(query);
  const visibleProducts = useMemo(() => {
    return products.filter((product) => {
      if (activeCategory !== "all" && product.categoryId !== activeCategory) return false;
      if (!normalizedQuery) return true;
      const haystack = normalizeSearch(`${product.name} ${product.description ?? ""} ${product.categoryName ?? ""}`);
      return haystack.includes(normalizedQuery);
    });
  }, [activeCategory, normalizedQuery, products]);

  return (
    <div id="products" className={`${styles.homeRoot} home-shop-root scroll-mt-32`}>
      <div className={styles.shopHead}>
        <div>
          <p className={styles.sectionEyebrow}>
            <span aria-hidden="true" className={styles.liveDot} />
            ویترین امروز · {faNumber(visibleProducts.length)} نان
          </p>
          <h1 className={styles.sectionTitle}>{shopHomeCopy.title}</h1>
          <p className={styles.sectionHint}>نان تازهٔ روز · تحویل حضوری یا پیک کاشمر</p>
        </div>
        <Link href="/products" className={styles.headingLink}>{shopHomeCopy.allLink} ←</Link>
      </div>

      <div className={styles.searchRow}>
        <label className={styles.searchBox}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 flex-none text-tart-muted">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input
            type="search"
            inputMode="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جست‌وجوی نان؛ مثلاً تنوری یا باگت"
            aria-label="جست‌وجوی نان در ویترین امروز"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="پاک کردن جست‌وجو"
              className={styles.searchClear}
            >
              ×
            </button>
          )}
        </label>
      </div>

      {menuCategories.length > 0 && (
        <div className={styles.tabs} role="tablist" aria-label="دسته‌بندی نان‌ها">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            className={`${styles.tab} ${activeCategory === "all" ? styles.tabActive : ""}`}
            onClick={() => setActiveCategory("all")}
          >
            همه
          </button>
          {menuCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === category.id}
              className={`${styles.tab} ${activeCategory === category.id ? styles.tabActive : ""}`}
              onClick={() => setActiveCategory(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      <div className={styles.shopBody}>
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
            <p>{normalizedQuery ? "نانی با این نام پیدا نشد؛ عبارت دیگری را امتحان کنید." : shopHomeCopy.empty}</p>
            {normalizedQuery && (
              <button type="button" onClick={() => setQuery("")} className={styles.emptyAction}>
                پاک کردن جست‌وجو
              </button>
            )}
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
    </div>
  );
}
