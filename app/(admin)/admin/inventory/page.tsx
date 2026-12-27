import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import InventoryManager, { type InventoryProduct } from "@/components/admin/InventoryManager";
import { loadBakeSuggestions, type BakeSuggestion } from "@/lib/bake-suggest";

export const dynamic = "force-dynamic";
export const metadata = { title: "موجودی روزانه | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminInventoryPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let products: InventoryProduct[] = [];
  let suggestions: Record<string, BakeSuggestion> = {};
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
      const rows = data ?? [];
      const productIds = rows.map((product) => product.id);
      const { data: waits, error: waitError } = await supabase
        .from("product_wait_requests")
        .select("product_id")
        .eq("wait_date", today)
        .is("notified_at", null)
        .in("product_id", productIds);
      if (waitError) {
        loadError = "شمار منتظران «خبرم کن» بارگذاری نشد؛ اجرای مهاجرت آن را بررسی کنید.";
      }
      const waitingCounts = new Map<string, number>();
      for (const row of waits ?? []) {
        waitingCounts.set(row.product_id, (waitingCounts.get(row.product_id) ?? 0) + 1);
      }
      products = rows.map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        dailyStock: Number(product.daily_stock) || 0,
        orderedToday: dailyStockUsedToday(product, today),
        availableToday: Boolean(product.is_available_today),
        waitingCount: waitingCounts.get(product.id) ?? 0
      }));
      const map = await loadBakeSuggestions(supabase, today).catch(() => new Map<string, BakeSuggestion>());
      suggestions = Object.fromEntries(map.entries());
    }
  } else {
    loadError = "پایگاه‌داده متصل نیست.";
  }

  return (
    <InventoryManager
      initialProducts={products}
      suggestions={suggestions}
      todayLabel={formatJalali(`${today}T12:00:00+03:30`, true)}
      loadError={loadError}
      productsCountLabel={faNumber(products.length)}
    />
  );
}
