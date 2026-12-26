"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type StoreCategory = { id: string; name: string; slug: string };

/** نوار دسته‌بندی محصولات به‌شکل چیپ‌های سریع؛ در صفحهٔ محصولات خود کاتالوگ همین نوار را دارد */
export default function StoreCategoryNav({ categories }: { categories: StoreCategory[] }) {
  const pathname = usePathname();
  if (!categories.length || pathname.startsWith("/products") || pathname === "/") return null;
  return (
    <nav aria-label="دسته‌بندی محصولات" className="border-t border-tart-charcoal/6 bg-tart-cream/60">
      <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-5 [&::-webkit-scrollbar]:hidden">
        <Link
          href="/products"
          className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-tart-charcoal px-4 text-xs font-bold text-white transition-colors hover:bg-tart-red"
        >
          همهٔ نان‌ها
        </Link>
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${encodeURIComponent(category.id)}`}
            className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-tart-line bg-tart-surface px-4 text-xs font-semibold text-tart-ink-soft transition-colors hover:border-tart-accent/35 hover:text-tart-accent-strong"
          >
            {category.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}
