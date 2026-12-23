import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { dailyStockRemaining, dailyStockUsedToday, tehranToday } from "@/lib/admin/tehran";
import { formatToman, faNumber } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import {
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_WEEKDAYS,
  nextMonthlySubscriptionDate,
  nextSubscriptionDate,
  shiftDate,
  subscriptionDraftStatusLabel,
  subscriptionSlotLabel,
  subscriptionWeekdayOfDate
} from "@/lib/subscriptions";
import {
  subscriptionCadenceOf,
  subscriptionCadenceLabel
} from "@/lib/subscription-cadence";
import SubscriptionSetup, { type SubscriptionProductOption, type SubscriptionZoneOption } from "@/components/account/SubscriptionSetup";
import SubscriptionActions from "@/components/account/SubscriptionActions";
import SubscriptionBasketEditor from "@/components/account/SubscriptionBasketEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "اشتراک نان", robots: { index: false } };

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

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

export default async function SubscriptionsPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/subscriptions");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();

  const [{ data: products }, { data: zones }, { data: subscription }] = supabase
    ? await Promise.all([
        supabase
          .from("products")
          .select("id, name, price, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date, min_order_qty, max_order_qty")
          .eq("is_active", true)
          .order("sort_order")
          .order("name"),
        supabase
          .from("delivery_zones")
          .select("id, name, base_cost, free_delivery_threshold")
          .eq("is_active", true)
          .order("sort_order"),
        supabase
          .from("bread_subscriptions")
          .select("id, status, cadence, weekday, day_of_month, delivery_method, delivery_time_slot, delivery_address, delivery_zone_id, skip_next_date, created_at")
          .eq("customer_id", session!.customer.id)
          .neq("status", "cancelled")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      ])
    : [{ data: [] }, { data: [] }, { data: null }];

  const productOptions: SubscriptionProductOption[] = (products ?? []).map((product: any) => {
    const remaining = product.is_available_today
      ? dailyStockRemaining(product.daily_stock, dailyStockUsedToday(product, today))
      : 0;
    const minQty = Number(product.min_order_qty ?? 1);
    const maxQty = Number(product.max_order_qty ?? 20);
    const price = Number(product.price ?? 0);
    const inStock = remaining < 0 || remaining >= minQty;
    const available = Boolean(product.is_active) && Boolean(product.is_available_today) && price > 0 && inStock;
    const stockLabel = price <= 0
      ? "قیمت روز تماس"
      : !product.is_available_today
        ? "امروز عرضه نمی‌شود"
        : remaining === 0
          ? "ناموجود امروز"
          : remaining < 0
            ? "قابل سفارش"
            : `${faNumber(remaining)} عدد امروز`;
    return {
      id: product.id,
      name: product.name,
      price,
      remaining,
      available,
      minQty,
      maxQty,
      stockLabel: available || !inStock || remaining === 0 || price <= 0 || !product.is_available_today ? stockLabel : `${stockLabel} — کمتر از حد سفارش`
    };
  });

  const zoneOptions: SubscriptionZoneOption[] = (zones ?? []).map((zone: any) => ({
    id: zone.id,
    name: zone.name,
    baseCost: Number(zone.base_cost ?? 0),
    freeDeliveryThreshold: zone.free_delivery_threshold === null ? null : Number(zone.free_delivery_threshold)
  }));

  /* نتیجهٔ Promise.all دو شیء نتیجهٔ کوئری است؛ آرایهٔ داده از داخل .data خوانده می‌شود */
  const [subscriptionItemsResult, draftsResult] = subscription
    ? await Promise.all([
        supabase!
          .from("bread_subscription_items")
          .select("product_id, qty")
          .eq("subscription_id", subscription.id)
          .order("created_at"),
        supabase!
          .from("bread_subscription_drafts")
          .select("id, delivery_date, status, items, order_id, created_at")
          .eq("subscription_id", subscription.id)
          .order("delivery_date", { ascending: false })
          .limit(8)
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];

  const draftRows = ((draftsResult?.data ?? []) as unknown as { id: string; delivery_date: string; status: string; items: unknown; order_id: string | null; created_at: string }[]);
  const itemRows = ((subscriptionItemsResult?.data ?? []) as unknown as { product_id: string; qty: number }[]);
  const orderIds = draftRows.map((draft) => draft.order_id).filter((value): value is string => Boolean(value));
  const referencedProductIds = new Set<string>([
    ...itemRows.map((item) => item.product_id),
    ...draftRows.flatMap((draft) => parseDraftItems(draft.items).map((item) => item.productId))
  ]);

  const [{ data: referencedProducts }, { data: orders }] = supabase && referencedProductIds.size
    ? await Promise.all([
        supabase.from("products").select("id, name, slug, price, is_active").in("id", [...referencedProductIds]),
        orderIds.length
          ? supabase.from("orders").select("id, order_number, status").in("id", orderIds)
          : Promise.resolve({ data: [] })
      ])
    : [{ data: [] }, { data: [] }];

  const productById = new Map<string, any>((referencedProducts ?? []).map((product: any) => [product.id, product]));
  const orderById = new Map<string, any>((orders ?? []).map((order: any) => [order.id, order]));

  const cadence = subscriptionCadenceOf(subscription?.cadence);
  const cadenceLabel = subscriptionCadenceLabel(cadence);
  const defaultDayOfMonth = Math.min(31, Math.max(1, Number(today.slice(8, 10)) || 1));
  const deliveryDayLabel = cadence === "monthly"
    ? `روز ${faNumber(Number(subscription?.day_of_month ?? 1))} ماه`
    : (SUBSCRIPTION_WEEKDAYS[Number(subscription?.weekday ?? 0)] ?? "—");

  const pendingDraft = draftRows.find((draft) => draft.status === "pending") ?? null;
  const nextDate = subscription
    ? (() => {
        if (pendingDraft) return pendingDraft.delivery_date;
        let candidate = cadence === "monthly"
          ? nextMonthlySubscriptionDate(Number(subscription.day_of_month ?? 1), today)
          : nextSubscriptionDate(Number(subscription.weekday ?? 0), today);
        for (let step = 0; step < 4; step += 1) {
          const clash = draftRows.some((draft) => draft.delivery_date === candidate && draft.status !== "cancelled");
          if (!clash) break;
          candidate = cadence === "monthly"
            ? nextMonthlySubscriptionDate(Number(subscription.day_of_month ?? 1), shiftDate(candidate, 1))
            : shiftDate(candidate, 7);
        }
        return candidate;
      })()
    : today;

  const cycleSubtotal = itemRows.reduce((sum, item) => {
    const product = productById.get(item.product_id);
    return sum + (product ? Number(product.price ?? 0) * item.qty : 0);
  }, 0);
  const hasUnpricedItem = itemRows.some((item) => Number(productById.get(item.product_id)?.price ?? 0) <= 0);

  return (
    <section className="space-y-6" aria-labelledby="subscriptions-title">
      <div>
        <p className="text-xs font-bold text-tart-red-dark">خرید همیشگی</p>
        <h2 id="subscriptions-title" className="mt-1 text-2xl font-extrabold">اشتراک نان</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
          سبد نان، دورهٔ هفتگی یا ماهانه، روز تحویل و بازهٔ تحویل را یک‌بار انتخاب کنید؛ در هر دوره پیش‌نویس سفارش ساخته
          می‌شود و با پیامک یادآوری می‌شویم تا آن را تأیید یا تغییر دهید و سپس پرداخت کنید.
        </p>
      </div>

      {!subscription ? (
        <SubscriptionSetup
          weekdays={SUBSCRIPTION_WEEKDAYS}
          slots={DELIVERY_SLOTS}
          products={productOptions}
          zones={zoneOptions}
          defaultWeekday={subscriptionWeekdayOfDate(today)}
          defaultDayOfMonth={defaultDayOfMonth}
        />
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="active-subscription-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-tart-red-dark">اشتراک من · {cadenceLabel}</p>
                <h3 id="active-subscription-title" className="mt-1 text-lg font-extrabold">
                  {deliveryDayLabel} · {subscriptionSlotLabel(subscription.delivery_time_slot)}
                </h3>
              </div>
              <span
                className={`rounded-full px-4 py-2 text-xs font-bold ${
                  subscription.status === "active" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"
                }`}
              >
                {SUBSCRIPTION_STATUS_LABELS[subscription.status as "active" | "paused"] ?? subscription.status}
              </span>
            </div>

            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-tart-cream p-3">
                <dt className="text-tart-muted">دوره و روز</dt>
                <dd className="mt-1 font-bold">{cadenceLabel} — {deliveryDayLabel}</dd>
              </div>
              <div className="rounded-xl bg-tart-cream p-3">
                <dt className="text-tart-muted">روش تحویل</dt>
                <dd className="mt-1 font-bold">{subscription.delivery_method === "pickup" ? "تحویل حضوری از مجتمع" : "ارسال با پیک در کاشمر"}</dd>
                {subscription.delivery_method === "courier" && subscription.delivery_address && (
                  <dd className="mt-1 text-[11px] leading-6 text-tart-muted">{subscription.delivery_address}</dd>
                )}
              </div>
              <div className="rounded-xl bg-tart-cream p-3">
                <dt className="text-tart-muted">تحویل بعدی</dt>
                <dd className="mt-1 font-bold">{pendingDraft ? `${formatJalali(`${nextDate}T12:00:00+03:30`, true)} (در انتظار تأیید)` : formatJalali(`${nextDate}T12:00:00+03:30`, true)}</dd>
              </div>
              <div className="rounded-xl bg-tart-cream p-3">
                <dt className="text-tart-muted">جمع {cadenceLabel} نان‌ها</dt>
                <dd className="mt-1 font-nums font-bold text-tart-red-dark">{formatToman(cycleSubtotal)}</dd>
                {hasUnpricedItem && <dd className="mt-1 text-[11px] text-tart-muted">قیمت برخی نان‌ها روز تماس است.</dd>}
              </div>
            </dl>

            {subscription.status === "paused" && (
              <p className="mt-4 rounded-xl bg-tart-gold/12 px-4 py-3 text-xs leading-6 text-tart-brown">
                اشتراک موقتاً متوقف است؛ تا وقتی «ادامه» را نزنید، پیش‌نویس سفارش تازه‌ای ساخته نمی‌شود.
              </p>
            )}
            {subscription.skip_next_date && (
              <p className="mt-4 rounded-xl bg-tart-cream px-4 py-3 text-xs leading-6 text-tart-muted">
                {cadence === "monthly" ? "ماه" : "هفتهٔ"} {formatJalali(`${subscription.skip_next_date}T12:00:00+03:30`, true)} رد شده است؛ آن دوره سفارشی ساخته نمی‌شود.
              </p>
            )}

            <SubscriptionBasketEditor
              subscriptionId={subscription.id}
              cadenceLabel={cadenceLabel}
              products={productOptions}
              initialQuantities={Object.fromEntries(itemRows.map((item) => [item.product_id, Number(item.qty)]))}
            >
              <ul className="space-y-1.5 text-sm">
                {itemRows.map((item) => {
                  const product = productById.get(item.product_id);
                  return (
                    <li key={item.product_id} className="flex justify-between gap-3">
                      <span>
                        {product?.name ?? "نان"}
                        {product && !product.is_active && <span className="mr-2 rounded-full bg-tart-charcoal/6 px-2 py-0.5 text-[10px] font-bold text-tart-muted">فعلاً عرضه نمی‌شود</span>}
                        <span className="mr-2 font-nums text-xs text-tart-muted">× {faNumber(item.qty)}</span>
                      </span>
                      <span className="font-nums text-xs">{product && Number(product.price) > 0 ? formatToman(Number(product.price) * item.qty, false) : "قیمت روز تماس"}</span>
                    </li>
                  );
                })}
                {itemRows.length === 0 && <li className="text-xs text-tart-muted">سبد این اشتراک خالی است.</li>}
              </ul>
              {subscription.delivery_method === "courier" && (
                <p className="mt-2 text-[11px] text-tart-muted">هزینهٔ ارسال با پیک و کد تخفیف هنگام تأیید پیش‌نویس روی مبلغ افزوده می‌شود.</p>
              )}
            </SubscriptionBasketEditor>

            <div className="mt-4 border-t border-tart-charcoal/8 pt-4">
              <SubscriptionActions
                subscriptionId={subscription.id}
                status={subscription.status === "paused" ? "paused" : "active"}
                cadence={cadence}
                skipNextDateLabel={subscription.skip_next_date ? formatJalali(`${subscription.skip_next_date}T12:00:00+03:30`, true) : null}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="subscription-drafts-title">
            <div className="mb-4">
              <p className="text-xs font-bold text-tart-red-dark">سفارش‌های اشتراک</p>
              <h3 id="subscription-drafts-title" className="mt-1 text-lg font-extrabold">پیش‌نویس‌ها و سفارش‌ها</h3>
              <p className="mt-1 text-xs leading-6 text-tart-muted">در روز انتخابی هر دوره، پیش‌نویس سفارش از همین سبد ساخته می‌شود؛ بازبینی، تغییر یا تأیید آن با شماست.</p>
            </div>

            {draftRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 p-6 text-center text-sm leading-7 text-tart-muted">
                هنوز پیش‌نویسی ساخته نشده است؛ در «{deliveryDayLabel}» پیش‌نویس دورهٔ شما همین‌جا ظاهر می‌شود.
              </p>
            ) : (
              <ul className="space-y-3">
                {draftRows.map((draft) => {
                  const order = draft.order_id ? orderById.get(draft.order_id) : null;
                  const draftItems = parseDraftItems(draft.items);
                  const draftTotal = draftItems.reduce((sum, item) => sum + Number(productById.get(item.productId)?.price ?? 0) * item.qty, 0);
                  const expired = draft.delivery_date < today;
                  return (
                    <li key={draft.id} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-sm">{formatJalali(`${draft.delivery_date}T12:00:00+03:30`, true)}</strong>
                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                            draft.status === "pending"
                              ? "bg-tart-gold/15 text-tart-brown"
                              : draft.status === "ordered"
                                ? "bg-tart-green/10 text-tart-green"
                                : "bg-tart-charcoal/6 text-tart-muted"
                          }`}
                        >
                          {subscriptionDraftStatusLabel(draft.status, cadence)}
                        </span>
                      </div>
                      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tart-muted">
                        {draftItems.map((item) => (
                          <li key={item.productId}>
                            {productById.get(item.productId)?.name ?? "نان"} × {faNumber(item.qty)}
                          </li>
                        ))}
                      </ul>
                      {draft.status === "pending" && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-nums text-xs font-bold text-tart-red-dark">
                            {draftTotal > 0 ? `برآورد: ${formatToman(draftTotal)}` : "قیمت روز تماس"}
                          </span>
                          {expired ? (
                            <span className="text-[11px] text-tart-muted">روز این پیش‌نویس گذشته است.</span>
                          ) : (
                            <Link
                              href={`/account/subscriptions/drafts/${draft.id}`}
                              className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark"
                            >
                              بازبینی و تأیید سفارش
                            </Link>
                          )}
                        </div>
                      )}
                      {draft.status === "ordered" && order && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <Link href={`/orders/${order.order_number}`} dir="ltr" className="font-latin font-nums font-bold text-tart-red-dark">
                            {order.order_number}
                          </Link>
                          <span className="rounded-full bg-tart-charcoal/6 px-3 py-1 text-[10px] font-bold text-tart-muted">
                            {statusLabels[order.status] ?? order.status}
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
