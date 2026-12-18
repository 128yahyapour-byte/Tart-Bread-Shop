import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import PhoneOrderForm, { type PhoneOrderProduct, type PhoneOrderZone } from "@/components/admin/PhoneOrderForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "ثبت سفارش تلفنی | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function PhoneOrderPage() {
  await requireAdmin("accountant");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let products: PhoneOrderProduct[] = [];
  let zones: PhoneOrderZone[] = [];
  let loadError: string | null = null;

  if (supabase) {
    const [productsResult, zonesResult] = await Promise.all([
      supabase
        .from("products")
        .select("id, name, price, weight_grams, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("delivery_zones")
        .select("id, name, base_cost, free_delivery_threshold, cash_on_delivery_enabled")
        .eq("is_active", true)
        .order("sort_order")
    ]);
    if (productsResult.error || zonesResult.error) {
      loadError = "خواندن محصولات یا محدوده‌های ارسال انجام نشد؛ کمی بعد دوباره تلاش کنید.";
    } else {
      products = (productsResult.data ?? []).map((product: any) => ({
        id: product.id,
        name: product.name,
        price: Number(product.price) || 0,
        weightGrams: product.weight_grams ? Number(product.weight_grams) : null,
        availableToday: Boolean(product.is_available_today),
        remaining: !product.is_available_today
          ? 0
          : dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product, today)),
        minQty: Math.max(1, Number(product.min_order_qty) || 1),
        maxQty: Math.max(1, Number(product.max_order_qty) || 20)
      }));
      zones = (zonesResult.data ?? []).map((zone: any) => ({
        id: zone.id,
        name: zone.name,
        baseCost: Number(zone.base_cost) || 0,
        freeDeliveryThreshold: zone.free_delivery_threshold === null ? null : Number(zone.free_delivery_threshold),
        cashOnDeliveryEnabled: Boolean(zone.cash_on_delivery_enabled)
      }));
    }
  } else {
    loadError = missingConfigMessage();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-xs font-bold text-tart-red-dark">← همهٔ سفارش‌ها</Link>
          <h1 className="mt-1 text-2xl font-extrabold">ثبت سفارش تلفنی</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
            سفارش تلفنی با همان قواعد فروشگاه ثبت می‌شود: موجودی روزانه، ظرفیت بازهٔ تحویل، حداقل تعداد و کد تخفیف سمت سرور بررسی و به‌صورت تراکنشی رزرو می‌شوند.
          </p>
        </div>
        <span className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold">منبع سفارش: تلفنی</span>
      </div>

      <PhoneOrderForm products={products} zones={zones} today={today} loadError={loadError} />
    </div>
  );
}
