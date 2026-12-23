import type { DbClient } from "@/lib/db-client";
import { dailyStockRemaining, dailyStockUsedToday } from "@/lib/admin/tehran";
import { env } from "@/lib/env";
import { sendSms, isSmsReady } from "@/lib/auth/sms";
import { sendWebPushToCustomer } from "@/lib/web-push";

export type WaitlistProduct = {
  id: string;
  name: string;
  slug: string;
  is_active?: boolean | null;
  is_available_today?: boolean | null;
  daily_stock?: number | null;
  daily_stock_used?: number | null;
  daily_stock_date?: string | null;
};

/** محصول امروز قابل سفارش نیست: یا امروز پخت نمی‌شود یا سقف پخت امروز تمام شده است. */
export function productIsUnavailableToday(
  product: Pick<WaitlistProduct, "is_available_today" | "daily_stock" | "daily_stock_used" | "daily_stock_date">,
  today: string
): boolean {
  if (!product.is_available_today) return true;
  return dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product, today)) === 0;
}

/** شناسهٔ محصول‌هایی که این مشتری برای امروز در انتظار خبرشان است. */
export async function getWaitingProductIds(
  supabase: DbClient,
  customerId: string,
  productIds: string[],
  today: string
): Promise<Set<string>> {
  if (!productIds.length) return new Set();
  const { data, error } = await supabase
    .from("product_wait_requests")
    .select("product_id")
    .eq("customer_id", customerId)
    .eq("wait_date", today)
    .in("product_id", [...new Set(productIds)]);
  if (error) return new Set();
  return new Set((data ?? []).map((row: any) => row.product_id));
}

/**
 * وقتی محصول دوباره امروز قابل سفارش شد، هر درخواست بازِ همان روز را فقط
 * یک‌بار علامت می‌زند و برای مشتری اعلان درون‌برنامه‌ای و در صورت تنظیم کلید
 * پیامک، پیامک پیوند صفحهٔ محصول می‌فرستد.
 */
export async function notifyWaitingCustomers(
  supabase: DbClient,
  product: WaitlistProduct,
  today: string
): Promise<{ notified: number; smsSent: number }> {
  if (!product.id || !product.name || !product.slug) return { notified: 0, smsSent: 0 };
  if (product.is_active === false) return { notified: 0, smsSent: 0 };
  if (productIsUnavailableToday(product, today)) return { notified: 0, smsSent: 0 };

  const { data: requests, error } = await supabase
    .from("product_wait_requests")
    .select("id, customer_id")
    .eq("product_id", product.id)
    .eq("wait_date", today)
    .is("notified_at", null)
    .order("created_at", { ascending: true });
  if (error || !(requests ?? []).length) return { notified: 0, smsSent: 0 };

  const customerIds = [...new Set((requests ?? []).map((row: any) => row.customer_id).filter(Boolean))];
  const { data: customers } = customerIds.length
    ? await supabase.from("customers").select("id, phone").in("id", customerIds)
    : { data: [] };
  const phoneById = new Map<string, string>((customers ?? []).map((customer: any) => [customer.id, customer.phone as string]));

  const url = `${env.siteUrl.replace(/\/$/, "")}/products/${product.slug}`;
  let notified = 0;
  let smsSent = 0;

  for (const request of requests ?? []) {
    const now = new Date().toISOString();
    const { data: claimed, error: claimError } = await supabase
      .from("product_wait_requests")
      .update({ notified_at: now })
      .eq("id", request.id)
      .is("notified_at", null)
      .select("id")
      .maybeSingle();
    if (claimError || !claimed) continue;
    notified += 1;

    try {
      await supabase.from("notifications").insert({
        user_type: "customer",
        user_id: request.customer_id,
        type: "product_available",
        title: `نان «${product.name}» موجود شد`,
        body: `نان «${product.name}» امروز دوباره قابل سفارش شد؛ برای دیدن و سفارش به صفحهٔ محصول بروید.`,
        link: `/products/${product.slug}`,
        priority: "normal"
      });
    } catch {
      // خطای اعلان درون‌برنامه‌ای نباید پیامک یا بقیهٔ منتظران را متوقف کند.
    }

    try {
      await sendWebPushToCustomer(
        request.customer_id,
        {
          title: `نان «${product.name}» موجود شد`,
          body: `نان «${product.name}» امروز دوباره قابل سفارش شد؛ برای دیدن و سفارش به صفحهٔ محصول بروید.`,
          link: `/products/${product.slug}`,
          tag: `waitlist-${product.id}`
        },
        supabase
      );
    } catch {
      // خطای اعلان فشاری نباید پیامک یا بقیهٔ منتظران را متوقف کند.
    }

    const phone = phoneById.get(request.customer_id);
    if ((await isSmsReady()) && phone) {
      try {
        const sms = await sendSms(
          phone,
          `نان «${product.name}» امروز موجود شد: ${url}`,
          "waitlist"
        );
        if (sms.sent) smsSent += 1;
      } catch {
        // خطای پیامک نباید بقیهٔ منتظران را متوقف کند.
      }
    }
  }

  return { notified, smsSent };
}
