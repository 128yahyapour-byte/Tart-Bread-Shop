import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import SubscriptionDraftReview, { type DraftReviewItem, type DraftReviewZone } from "@/components/account/SubscriptionDraftReview";
import { subscriptionCadenceOf, subscriptionCadenceLabel } from "@/lib/subscription-cadence";

export const dynamic = "force-dynamic";
export const metadata = { title: "تأیید سفارش اشتراک نان", robots: { index: false } };

interface DraftItem {
  productId: string;
  qty: number;
}

function parseDraftItems(value: unknown): DraftItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const productId = typeof entry?.productId === "string" ? entry.productId : "";
    const qty = Number(entry?.qty ?? 0);
    return productId && qty > 0 ? [{ productId, qty }] : [];
  });
}

export default async function SubscriptionDraftPage({ params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  if (!session || !supabase) notFound();

  const { data: draft } = await supabase
    .from("bread_subscription_drafts")
    .select("id, subscription_id, delivery_date, status, items, order_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!draft) notFound();

  const { data: subscription } = await supabase
    .from("bread_subscriptions")
    .select("id, customer_id, status, cadence, delivery_method, delivery_address, delivery_zone_id, delivery_time_slot")
    .eq("id", draft.subscription_id)
    .maybeSingle();
  if (!subscription || subscription.customer_id !== session.customer.id) notFound();
  if (draft.status !== "pending") redirect("/account/subscriptions");
  const cadence = subscriptionCadenceOf(subscription.cadence);
  const cadenceLabel = subscriptionCadenceLabel(cadence);

  const draftItems = parseDraftItems(draft.items);
  const productIds = draftItems.map((item) => item.productId);
  const [{ data: products }, { data: zone }] = await Promise.all([
    productIds.length
      ? supabase.from("products").select("id, name, price, is_active, min_order_qty, max_order_qty").in("id", productIds)
      : Promise.resolve({ data: [] }),
    subscription.delivery_method === "courier" && subscription.delivery_zone_id
      ? supabase
          .from("delivery_zones")
          .select("id, name, base_cost, free_delivery_threshold, cash_on_delivery_enabled")
          .eq("id", subscription.delivery_zone_id)
          .maybeSingle()
      : Promise.resolve({ data: null })
  ]);

  const productById = new Map<string, any>((products ?? []).map((product: any) => [product.id, product]));
  const items: DraftReviewItem[] = draftItems.map((item) => {
    const product = productById.get(item.productId);
    return {
      productId: item.productId,
      name: product?.name ?? "نان",
      price: Number(product?.price ?? 0),
      qty: item.qty,
      minQty: Number(product?.min_order_qty ?? 1),
      maxQty: Number(product?.max_order_qty ?? 99),
      isActive: Boolean(product?.is_active)
    };
  });

  const zoneInfo: DraftReviewZone | null = zone
    ? {
        id: zone.id,
        name: zone.name,
        baseCost: Number(zone.base_cost ?? 0),
        freeDeliveryThreshold: zone.free_delivery_threshold === null ? null : Number(zone.free_delivery_threshold),
        cashOnDeliveryEnabled: Boolean(zone.cash_on_delivery_enabled)
      }
    : null;

  return (
    <section className="space-y-5" aria-labelledby="draft-review-title">
      <div>
        <Link href="/account/subscriptions" className="text-xs font-bold text-tart-red-dark">← بازگشت به اشتراک نان</Link>
        <p className="mt-2 text-xs font-bold text-tart-red-dark">پیش‌نویس اشتراک {cadenceLabel}</p>
        <h2 id="draft-review-title" className="mt-1 text-2xl font-extrabold">بازبینی و تأیید سفارش</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
          روز {formatJalali(`${draft.delivery_date}T12:00:00+03:30`, true)}؛ سبد و بازهٔ تحویل را بررسی کنید، در صورت نیاز تغییر دهید
          و سپس برای پرداخت تأیید کنید.
        </p>
      </div>

      <SubscriptionDraftReview
        draftId={draft.id}
        deliveryDate={draft.delivery_date}
        deliveryDateLabel={formatJalali(`${draft.delivery_date}T12:00:00+03:30`, true)}
        cadence={cadence}
        method={subscription.delivery_method}
        address={subscription.delivery_address ?? null}
        defaultSlot={subscription.delivery_time_slot}
        slots={DELIVERY_SLOTS}
        items={items}
        zone={zoneInfo}
      />
    </section>
  );
}
