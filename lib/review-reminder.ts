import { getSupabaseAdmin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendSms, isSmsConfigured } from "@/lib/auth/sms";

/** لنگر فرم نظر در صفحهٔ محصول */
const REVIEW_LINK_ANCHOR = "#product-reviews-title";

/**
 * یادآوری یک‌بارهٔ نظرخواهی برای سفارش تحویل‌شده.
 *
 * فقط برای سفارش «تحویل‌شده» با حساب مشتری اجرا می‌شود؛ محصول‌هایی را که مشتری
 * از قبل نظر داده کنار می‌گذارد و نام محصول‌های باقی‌مانده را در اعلان درون‌سایتی
 * و (اگر کلید پیامک تنظیم شده باشد) در یک پیامک با پیوند فرم نظر همان محصول
 * می‌آورد. ستون review_reminder_sent_at روی سفارش، پیش از ارسال و به‌صورت
 * اتمیک گرفته می‌شود تا برای هر سفارش هرگز دو بار فرستاده نشود. همهٔ خطاها
 * بی‌صدا برگردانده می‌شوند تا تغییر وضعیت سفارش هرگز قربانی یادآوری نشود.
 */
export async function sendDeliveredReviewReminder(
  orderId: string
): Promise<{ sent: boolean; smsSent: boolean }> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return { sent: false, smsSent: false };

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, order_number, customer_id, customer_phone, status, review_reminder_sent_at")
      .eq("id", orderId)
      .maybeSingle();
    if (orderError || !order) return { sent: false, smsSent: false };
    if (order.status !== "delivered" || !order.customer_id || order.review_reminder_sent_at) {
      return { sent: false, smsSent: false };
    }

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("product_id, product_name")
      .eq("order_id", order.id);
    if (itemsError) return { sent: false, smsSent: false };

    const productIds = [
      ...new Set(
        ((items ?? []) as { product_id: string | null; product_name: string }[])
          .map((item) => item.product_id)
          .filter((value): value is string => Boolean(value))
      )
    ];
    if (!productIds.length) return { sent: false, smsSent: false };

    const [{ data: reviews, error: reviewsError }, { data: products, error: productsError }] = await Promise.all([
      supabase
        .from("product_reviews")
        .select("product_id")
        .eq("customer_id", order.customer_id)
        .in("product_id", productIds),
      supabase.from("products").select("id, name, slug").in("id", productIds)
    ]);
    if (reviewsError || productsError) return { sent: false, smsSent: false };

    const reviewed = new Set(
      ((reviews ?? []) as { product_id: string | null }[])
        .map((review) => review.product_id)
        .filter((value): value is string => Boolean(value))
    );
    const productById = new Map(
      ((products ?? []) as { id: string; name: string; slug: string | null }[]).map((product) => [product.id, product])
    );

    // نام محصول‌های سفارش، بدون تکرار و بدون آن‌هایی که مشتری از قبل نظر داده است.
    const pending: { name: string; slug: string | null }[] = [];
    const seen = new Set<string>();
    for (const item of (items ?? []) as { product_id: string | null; product_name: string }[]) {
      const productId = item.product_id;
      if (!productId || seen.has(productId) || reviewed.has(productId)) continue;
      seen.add(productId);
      const product = productById.get(productId);
      const name = product?.name ?? item.product_name;
      if (!name) continue;
      pending.push({ name, slug: product?.slug ?? null });
    }

    // نشانهٔ «ارسال‌شده» اتمیک گرفته می‌شود؛ اگر هم‌زمان یا قبلاً گرفته شده باشد، دست نگه می‌داریم.
    const { data: claimed, error: claimError } = await supabase
      .from("orders")
      .update({ review_reminder_sent_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("status", "delivered")
      .is("review_reminder_sent_at", null)
      .maybeSingle();
    if (claimError || !claimed) return { sent: false, smsSent: false };

    // همهٔ محصول‌ها قبلاً نظر داده شده‌اند: یادآوری‌ای لازم نیست، ولی نشانه ثبت شد.
    if (!pending.length) return { sent: false, smsSent: false };

    const { data: customer } = await supabase
      .from("customers")
      .select("full_name, phone")
      .eq("id", order.customer_id)
      .maybeSingle();
    const customerName = customer?.full_name ? String(customer.full_name).trim() : "";
    const phone = customer?.phone || order.customer_phone || "";
    const siteUrl = env.siteUrl.replace(/\/$/, "");
    const linkProduct = pending.find((product) => product.slug) ?? null;
    const link = linkProduct ? `/products/${linkProduct.slug}${REVIEW_LINK_ANCHOR}` : "/account/orders";
    const names = pending.map((product) => product.name).join("، ");

    const title = `نظر شما دربارهٔ ${names} چیست؟`;
    const body = `سفارش ${order.order_number} تحویل شد${customerName ? ` ${customerName} عزیز` : ""}؛ تجربه‌تان از ${names} را برای دیگران بنویسید.`;
    const smsText = `نان تارت: سفارش ${order.order_number} تحویل شد. نظر شما دربارهٔ ${names} برای ما ارزشمند است؛ ثبت نظر: ${siteUrl}${link}`;

    try {
      await supabase.from("notifications").insert({
        user_type: "customer",
        user_id: order.customer_id,
        type: "review_reminder",
        title,
        body,
        link,
        priority: "normal"
      });
    } catch {
      // خطای اعلان درون‌سایتی نباید مسیر را متوقف کند.
    }

    let smsSent = false;
    if (isSmsConfigured() && phone) {
      try {
        const result = await sendSms(phone, smsText, "review_reminder");
        smsSent = result.sent;
      } catch {
        // پیامک ناموفق هم اثری بر تغییر وضعیت و نشانهٔ سفارش ندارد.
      }
    }

    return { sent: true, smsSent };
  } catch {
    return { sent: false, smsSent: false };
  }
}
