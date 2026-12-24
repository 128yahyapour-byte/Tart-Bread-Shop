import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z
    .array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) }))
    .min(1, "حداقل یک نان برای اشتراک انتخاب کنید.")
    .max(50)
});

const noStore = { "Cache-Control": "private, no-store" };

/**
 * ویرایش سبد اشتراک فعال (هفتگی یا ماهانه) بدون تغییر روز، دوره، بازه یا روش تحویل.
 * اقلام در یک تابع اتمیک جایگزین می‌شوند و از پیش‌نویس دورهٔ بعد اعمال می‌شوند.
 */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const limit = checkRateLimit(request, "subscription-basket", 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد ذخیرهٔ سبد اشتراک زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای ویرایش سبد اشتراک ابتدا وارد حساب خود شوید." }, { status: 401, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: zodFirstError(parsed.error, "سبد اشتراک معتبر نیست.") },
      { status: 400, headers: noStore }
    );
  }
  const input = parsed.data;

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) {
      return NextResponse.json({ ok: false, message: "تعداد محصول از حد مجاز بیشتر است." }, { status: 400, headers: noStore });
    }
    quantities.set(item.productId, qty);
  }

  const { data: subscription, error: subscriptionError } = await supabase
    .from("bread_subscriptions")
    .select("id, customer_id, status, cadence")
    .eq("id", params.id)
    .maybeSingle();
  if (subscriptionError) return NextResponse.json({ ok: false, message: "خواندن اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  if (!subscription || subscription.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "اشتراک پیدا نشد یا دیگر در دسترس نیست." }, { status: 404, headers: noStore });
  }
  if (subscription.status === "cancelled") {
    return NextResponse.json({ ok: false, message: "اشتراک لغو شده است؛ سبد آن قابل ویرایش نیست." }, { status: 409, headers: noStore });
  }

  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, name, is_active, price, min_order_qty, max_order_qty")
    .in("id", [...quantities.keys()]);
  if (productError) {
    return NextResponse.json({ ok: false, message: "بررسی نان‌های انتخابی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  }
  const byId = new Map<string, any>((products ?? []).map((product: any) => [product.id, product]));
  for (const [productId, qty] of quantities) {
    const product = byId.get(productId);
    if (!product || !product.is_active) {
      return NextResponse.json({ ok: false, message: "یکی از نان‌های انتخابی دیگر در فروشگاه فعال نیست." }, { status: 409, headers: noStore });
    }
    if (Number(product.price) <= 0) {
      return NextResponse.json({ ok: false, message: "یکی از نان‌های انتخابی قیمت ثبت‌شده ندارد؛ آن را از سبد بردارید." }, { status: 409, headers: noStore });
    }
    const min = Number(product.min_order_qty ?? 1);
    const max = Number(product.max_order_qty ?? 99);
    if (qty < min || qty > max) {
      return NextResponse.json(
        { ok: false, message: `تعداد «${product.name}» باید بین ${min.toLocaleString("fa-IR")} و ${max.toLocaleString("fa-IR")} باشد.` },
        { status: 409, headers: noStore }
      );
    }
  }

  const itemsPayload = [...quantities].map(([productId, qty]) => ({ productId, qty }));
  const { data: oldRows } = await supabase
    .from("bread_subscription_items")
    .select("product_id, qty")
    .eq("subscription_id", subscription.id);
  const oldItems = ((oldRows ?? []) as { product_id: string; qty: number }[]).map((row) => ({
    productId: row.product_id,
    qty: Number(row.qty)
  }));

  const { data: result, error } = await supabase.rpc("replace_bread_subscription_items", {
    p_subscription: subscription.id,
    p_customer: session.customer.id,
    p_items: itemsPayload
  });
  if (error || !result?.ok) {
    return NextResponse.json(
      { ok: false, message: result?.message ?? "ذخیرهٔ سبد اشتراک انجام نشد؛ دوباره تلاش کنید." },
      { status: error ? 503 : 409, headers: noStore }
    );
  }

  await logAdminAction(
    null,
    "subscription_basket_update",
    "bread_subscription",
    subscription.id,
    { items: oldItems },
    { items: itemsPayload, cadence: subscription.cadence ?? "weekly" },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      itemsCount: Number(result.itemsCount ?? itemsPayload.length),
      message: "سبد اشتراک ذخیره شد؛ از دورهٔ بعد اعمال می‌شود."
    },
    { headers: noStore }
  );
}
