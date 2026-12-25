"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type StoreCategory = { id: string; name: string; slug: string };

/** نوار دسته‌بندی محصولات در بالای فروشگاه؛ در صفحهٔ محصولات خود کاتالوگ همین نوار را دارد */
export default function StoreCategoryNav({ categories }: { categories: StoreCategory[] }) {
  const pathname = usePathname();
  if (!categories.length || pathname.startsWith("/products")) return null;
  return (
    <nav aria-label="دسته‌بندی محصولات" className="border-t border-tart-charcoal/5 bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-5">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/products?category=${encodeURIComponent(category.id)}`}
            className="inline-flex min-h-12 shrink-0 items-center border-b-2 border-transparent px-4 py-3 text-[13px] font-medium text-tart-muted transition-colors hover:border-tart-charcoal/40 hover:text-tart-charcoal"
          >
            {category.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}
