import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import WasteManager, { type WasteProduct } from "@/components/admin/WasteManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ضایعات نان | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function WastePage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let products: WasteProduct[] = [];
  let productsError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, price")
      .eq("is_active", true)
      .order("name");
    if (error) {
      productsError = "فهرست محصولات فعال بارگذاری نشد؛ دوباره تلاش کنید.";
    } else {
      products = (data ?? []).map((product: any) => ({
        id: product.id,
        name: product.name,
        price: Number(product.price) || 0
      }));
    }
  } else {
    productsError = missingConfigMessage();
  }

  return <WasteManager initialDate={today} products={products} productsError={productsError} />;
}
