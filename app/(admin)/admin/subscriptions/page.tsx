import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import {
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_WEEKDAYS,
  subscriptionDraftStatusLabel
} from "@/lib/subscriptions";
import { subscriptionCadenceOf, subscriptionCadenceLabel } from "@/lib/subscription-cadence";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

export const dynamic = "force-dynamic";
export const metadata = { title: "اشتراک نان | پنل مدیریت نان تارت" };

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

export default async function AdminSubscriptionsPage() {
  await requireAdmin("accountant");
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">پایگاه‌داده متصل نیست؛ متغیر DATABASE_URL را تنظیم کنید.</p>;
  }

  const [{ data: subscriptions }, { data: drafts }] = await Promise.all([
    supabase
      .from("bread_subscriptions")
      .select("id, customer_id, status, cadence, weekday, day_of_month, delivery_method, delivery_time_slot, delivery_address, skip_next_date, created_at, cancelled_at")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("bread_subscription_drafts")
      .select("id, subscription_id, delivery_date, status, items, order_id, created_at")
      .order("delivery_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60)
  ]);

  const subscriptionRows = (subscriptions ?? []) as {
    id: string;
    customer_id: string;
    status: string;
    cadence: string | null;
    weekday: number | null;
    day_of_month: number | null;
    delivery_method: string;
    delivery_time_slot: string;
    delivery_address: string | null;
    skip_next_date: string | null;
    created_at: string;
    cancelled_at: string | null;
  }[];
  const draftRows = (drafts ?? []) as {
    id: string;
    subscription_id: string;
    delivery_date: string;
    status: string;
    items: unknown;
    order_id: string | null;
    created_at: string;
  }[];

  const subscriptionIds = new Set<string>([
    ...subscriptionRows.map((row) => row.id),
    ...draftRows.map((row) => row.subscription_id)
  ]);
  const customerIds = new Set<string>(subscriptionRows.map((row) => row.customer_id));
  const orderIds = draftRows.map((row) => row.order_id).filter((value): value is string => Boolean(value));
  const referencedProductIds = new Set<string>([
    ...draftRows.flatMap((row) => parseDraftItems(row.items).map((item) => item.productId))
  ]);

  const [{ data: extraSubscriptions }, { data: draftItems }, { data: customers }, { data: orders }] = await Promise.all([
    subscriptionIds.size
      ? supabase.from("bread_subscriptions").select("id, customer_id, cadence").in("id", [...subscriptionIds])
      : Promise.resolve({ data: [] }),
    subscriptionIds.size
      ? supabase.from("bread_subscription_items").select("subscription_id, product_id, qty").in("subscription_id", [...subscriptionIds])
      : Promise.resolve({ data: [] }),
    customerIds.size
      ? supabase.from("customers").select("id, full_name, phone").in("id", [...customerIds])
      : Promise.resolve({ data: [] }),
    orderIds.length
      ? supabase.from("orders").select("id, order_number, status, payment_status").in("id", orderIds)
      : Promise.resolve({ data: [] })
  ]);

  const subscriptionCustomer = new Map<string, string>();
  const subscriptionCadence = new Map<string, string>();
  for (const row of subscriptionRows) {
    subscriptionCustomer.set(row.id, row.customer_id);
    if (row.cadence) subscriptionCadence.set(row.id, row.cadence);
  }
  for (const row of (extraSubscriptions ?? []) as { id: string; customer_id: string; cadence?: string | null }[]) {
    if (!subscriptionCustomer.has(row.id)) subscriptionCustomer.set(row.id, row.customer_id);
    if (row.cadence && !subscriptionCadence.has(row.id)) subscriptionCadence.set(row.id, row.cadence);
  }
  const customerById = new Map<string, any>((customers ?? []).map((customer: any) => [customer.id, customer]));
  const orderById = new Map<string, any>((orders ?? []).map((order: any) => [order.id, order]));

  const allItems = (draftItems ?? []) as { subscription_id: string; product_id: string; qty: number }[];
  for (const item of allItems) referencedProductIds.add(item.product_id);
  const { data: itemProducts } = referencedProductIds.size
    ? await supabase.from("products").select("id, name").in("id", [...referencedProductIds])
    : { data: [] };
  const productById = new Map<string, any>((itemProducts ?? []).map((product: any) => [product.id, product]));

  const itemsBySubscription = new Map<string, { productId: string; qty: number }[]>();
  for (const item of allItems) {
    itemsBySubscription.set(item.subscription_id, [
      ...(itemsBySubscription.get(item.subscription_id) ?? []),
      { productId: item.product_id, qty: item.qty }
    ]);
  }

  const customerOf = (subscriptionId: string) => {
    const customerId = subscriptionCustomer.get(subscriptionId);
    return customerId ? customerById.get(customerId) : null;
  };

  const statusBadge = (status: string) =>
    status === "active"
      ? "bg-tart-green/10 text-tart-green"
      : status === "paused"
        ? "bg-tart-gold/15 text-tart-brown"
        : "bg-tart-charcoal/6 text-tart-muted";

  const cadenceBadge = (cadence: string | null) =>
    subscriptionCadenceOf(cadence) === "monthly"
      ? "bg-tart-gold/15 text-tart-brown"
      : "bg-tart-charcoal/6 text-tart-muted";

  const dayLabelFor = (row: { cadence: string | null; weekday: number | null; day_of_month: number | null }) =>
    subscriptionCadenceOf(row.cadence) === "monthly"
      ? `روز ${faNumber(Number(row.day_of_month ?? 1))} ماه`
      : (SUBSCRIPTION_WEEKDAYS[Number(row.weekday ?? 0)] ?? "—");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold">اشتراک نان</h1>
          <p className="mt-1 text-sm leading-6 text-tart-muted">
            هر مشتری می‌تواند یک اشتراک فعال داشته باشد؛ اشتراک‌ها هفتگی (روز هفته) یا ماهانه (روز ماه) هستند. در روز انتخابی برای
            مشتری پیش‌نویس سفارش ساخته می‌شود و پس از تأیید، سفارش واقعی با بررسی موجودی، ظرفیت بازه و کد تخفیف ثبت می‌شود.
          </p>
          <p className="mt-2 text-xs text-tart-muted">
            {faNumber(subscriptionRows.length)} اشتراک · {faNumber(draftRows.length)} پیش‌نویس/سفارش
          </p>
        </div>
        <Link
          href="/admin/subscription-calendar"
          className="inline-flex min-h-10 flex-none items-center gap-2 rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <rect x="3" y="5" width="18" height="16" rx="2.5" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
          تقویم تحویل اشتراک‌ها ←
        </Link>
      </header>

      <section className="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="admin-subscriptions-title">
        <div className="flex items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <h2 id="admin-subscriptions-title" className="text-base font-extrabold">اشتراک‌های مشتریان</h2>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(subscriptionRows.length)} مورد</span>
        </div>
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">مشتری</th>
              <th className="p-3 text-right font-bold">دوره</th>
              <th className="p-3 text-right font-bold">روز و بازه</th>
              <th className="p-3 text-right font-bold">روش تحویل</th>
              <th className="p-3 text-right font-bold">سبد اشتراک</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
              <th className="p-3 text-right font-bold">تاریخ ثبت</th>
            </tr>
          </thead>
          <tbody>
            {subscriptionRows.map((row) => {
              const customer = customerById.get(row.customer_id);
              const items = itemsBySubscription.get(row.id) ?? [];
              return (
                <tr key={row.id} className="border-b border-tart-charcoal/4 align-top hover:bg-tart-cream/50">
                  <td className="p-3 text-xs">
                    <strong className="block text-sm">{customer?.full_name ?? "—"}</strong>
                    <span dir="ltr" className="font-nums text-[10px] text-tart-muted">{customer?.phone ?? ""}</span>
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${cadenceBadge(row.cadence)}`}>
                      {subscriptionCadenceLabel(row.cadence)}
                    </span>
                  </td>
                  <td className="p-3 text-xs">
                    <strong>{dayLabelFor(row)}</strong>
                    <span className="mt-1 block text-[10px] text-tart-muted">{row.delivery_time_slot}</span>
                    {row.skip_next_date && (
                      <span className="mt-1 block text-[10px] text-tart-brown">ردشده: {formatJalali(`${row.skip_next_date}T12:00:00+03:30`, true)}</span>
                    )}
                  </td>
                  <td className="p-3 text-xs">
                    {row.delivery_method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"}
                    {row.delivery_method === "courier" && row.delivery_address && (
                      <span className="mt-1 block text-[10px] leading-5 text-tart-muted">{row.delivery_address}</span>
                    )}
                  </td>
                  <td className="p-3 text-xs">
                    {items.length ? (
                      <ul className="space-y-0.5">
                        {items.map((item) => (
                          <li key={item.productId} className="text-[11px]">
                            {productById.get(item.productId)?.name ?? "نان"} × {faNumber(item.qty)}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[11px] text-tart-muted">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusBadge(row.status)}`}>
                      {SUBSCRIPTION_STATUS_LABELS[row.status as keyof typeof SUBSCRIPTION_STATUS_LABELS] ?? row.status}
                    </span>
                    {row.cancelled_at && (
                      <span className="mt-1 block text-[10px] text-tart-muted">{formatJalali(row.cancelled_at)}</span>
                    )}
                  </td>
                  <td className="p-3 font-nums text-[11px] text-tart-muted">{formatJalali(row.created_at, true)}</td>
                </tr>
              );
            })}
            {subscriptionRows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4">
                  <AdminEmptyState
                    title="هنوز مشتری‌ای اشتراک نساخته است."
                    description="مشتریان از صفحهٔ «اشتراک نان» در حساب خود، اشتراک هفتگی یا ماهانه می‌سازند."
                    action={{ label: "دیدن مشتریان", href: "/admin/customers" }}
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="admin-subscription-drafts-title">
        <div className="flex items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <h2 id="admin-subscription-drafts-title" className="text-base font-extrabold">پیش‌نویس‌ها و سفارش‌های اشتراک</h2>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(draftRows.length)} مورد</span>
        </div>
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">روز تحویل</th>
              <th className="p-3 text-right font-bold">مشتری</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
              <th className="p-3 text-right font-bold">اقلام</th>
              <th className="p-3 text-right font-bold">سفارش</th>
              <th className="p-3 text-right font-bold">ساخته‌شده</th>
            </tr>
          </thead>
          <tbody>
            {draftRows.map((row) => {
              const customer = customerOf(row.subscription_id);
              const items = parseDraftItems(row.items);
              const order = row.order_id ? orderById.get(row.order_id) : null;
              return (
                <tr key={row.id} className="border-b border-tart-charcoal/4 align-top hover:bg-tart-cream/50">
                  <td className="p-3 font-nums text-xs font-bold">{formatJalali(`${row.delivery_date}T12:00:00+03:30`, true)}</td>
                  <td className="p-3 text-xs">
                    <strong className="block text-sm">{customer?.full_name ?? "—"}</strong>
                    <span dir="ltr" className="font-nums text-[10px] text-tart-muted">{customer?.phone ?? ""}</span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        row.status === "pending"
                          ? "bg-tart-gold/15 text-tart-brown"
                          : row.status === "ordered"
                            ? "bg-tart-green/10 text-tart-green"
                            : "bg-tart-charcoal/6 text-tart-muted"
                      }`}
                    >
                      {subscriptionDraftStatusLabel(row.status, subscriptionCadence.get(row.subscription_id))}
                    </span>
                  </td>
                  <td className="p-3 text-[11px]">
                    {items.length ? items.map((item) => `${productById.get(item.productId)?.name ?? "نان"} × ${faNumber(item.qty)}`).join("، ") : "—"}
                  </td>
                  <td className="p-3 text-xs">
                    {order ? (
                      <>
                        <Link href={`/admin/orders/${order.id}`} dir="ltr" className="font-latin font-nums font-bold text-tart-red-dark">{order.order_number}</Link>
                        <span className="mt-1 block text-[10px] text-tart-muted">
                          {order.payment_status === "paid" ? "پرداخت‌شده" : order.status === "cancelled" ? "لغوشده" : "در انتظار پرداخت"}
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] text-tart-muted">—</span>
                    )}
                  </td>
                  <td className="p-3 font-nums text-[11px] text-tart-muted">{formatJalali(row.created_at, true)}</td>
                </tr>
              );
            })}
            {draftRows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4">
                  <AdminEmptyState
                    title="هنوز پیش‌نویس یا سفارشی برای اشتراک‌ها ساخته نشده است."
                    description="در روز موعود هر اشتراک، پیش‌نویس سفارش این‌جا ساخته می‌شود."
                    action={{ label: "تقویم تحویل اشتراک‌ها", href: "/admin/subscription-calendar" }}
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
