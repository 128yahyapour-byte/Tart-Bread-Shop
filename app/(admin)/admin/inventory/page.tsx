import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import InventoryManager, { type InventoryProduct } from "@/components/admin/InventoryManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "موجودی روزانه | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminInventoryPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let products: InventoryProduct[] = [];
  let loadError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, slug, daily_stock, daily_stock_used, daily_stock_date, is_available_today")
      .eq("is_active", true)
      .order("name");
    if (error) {
      loadError = "فهرست موجودی بارگذاری نشد. مطمئن شوید مهاجرت پایگاه‌دادهٔ موجودی روزانه اجرا شده است.";
    } else {
      products = (data ?? []).map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        dailyStock: Number(product.daily_stock) || 0,
        orderedToday: dailyStockUsedToday(product, today),
        availableToday: Boolean(product.is_available_today)
      }));
    }
  } else {
    loadError = "پایگاه‌داده متصل نیست.";
  }

  return (
    <InventoryManager
      initialProducts={products}
      todayLabel={formatJalali(`${today}T12:00:00+03:30`, true)}
      loadError={loadError}
      productsCountLabel={faNumber(products.length)}
    />
  );
}
