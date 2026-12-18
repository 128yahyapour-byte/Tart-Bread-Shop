import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const legacyIds: Record<string, string> = {
  tannouri: "tanoori",
  feteer: "fateer",
  other: "wholegrain"
};

/** پیوندهای قدیمی product.html?id=... به صفحهٔ همان محصول در فروشگاه می‌روند. */
export default function LegacyProductPage({ searchParams }: { searchParams: { id?: string } }) {
  const id = (searchParams.id ?? "").trim().toLowerCase();
  const slug = legacyIds[id] ?? id;
  if (slug && /^[a-z0-9-]{2,80}$/.test(slug)) redirect(`/products/${slug}`);
  redirect("/products");
}
