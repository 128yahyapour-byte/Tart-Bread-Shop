"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type StoreCategory = { id: string; name: string; slug: string };

/** نوار دسته‌بندی محصولات در بالای فروشگاه؛ در صفحهٔ محصولات خود کاتالوگ همین نوار را دارد */
export default function StoreCategoryNav({ categories }: { categories: StoreCategory[] }) {
  const pathname = usePathname();
  if (!categories.length || pathname.startsWith("/products")) return null;
  return (
    <nav aria-label="دسته‌بندی محصولات" className="border-t border-tart-charcoal/6 bg-tart-cream/60">
      <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-5">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${encodeURIComponent(category.id)}`}
            className="relative inline-flex min-h-12 shrink-0 items-center px-4 py-3 text-[13px] font-medium text-tart-ink-soft transition-colors after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:origin-right after:scale-x-0 after:bg-tart-red after:transition-transform after:duration-300 hover:text-tart-ink hover:after:scale-x-100"
          >
            {category.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}
