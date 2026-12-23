import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { CUSTOMER_ORDER_STATUS_LABELS, orderPaymentChip } from "@/lib/account-order-view";
import ReorderOrderButton from "@/components/cart/ReorderOrderButton";
import AdminPagination from "@/components/admin/AdminPagination";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import { AdminResultsCount } from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "سفارش‌های من" };

const PAGE_SIZE = 10;

/* فیلتر وضعیت: «فعال» همهٔ وضعیت‌های پیش از تحویل را می‌گیرد */
const ACTIVE_STATUSES = ["new", "confirmed", "baking", "ready", "out_for_delivery"];
const CLOSED_STATUSES = ["cancelled", "returned"];
const statusFilters = [
  { key: "", label: "همه" },
  { key: "active", label: "فعال" },
  { key: "delivered", label: "تحویل‌شده" },
  { key: "cancelled", label: "لغوشده" }
];

export default async function OrdersPage({
  searchParams
}: {
  searchParams?: { status?: string; page?: string };
}) {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/orders");
  const supabase = getSupabaseAdmin();
  const status = statusFilters.some((filter) => filter.key && filter.key === searchParams?.status)
    ? (searchParams?.status ?? "")
    : "";
  const page = Math.max(1, Number(searchParams?.page) || 1);

  let count = 0;
  let orders: any[] = [];
  let loadFailed = false;
  if (supabase) {
    try {
      let query = supabase
        .from("orders")
        .select(
          "id, order_number, status, total, delivery_method, delivery_date, created_at, payment_method, payment_status, receipt_status",
          { count: "exact" }
        )
        .eq("customer_id", session.customer.id);
      if (status === "active") query = query.in("status", ACTIVE_STATUSES);
      else if (status === "delivered") query = query.eq("status", "delivered");
      else if (status === "cancelled") query = query.in("status", CLOSED_STATUSES);
      const from = (page - 1) * PAGE_SIZE;
      const result = await query
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (result.error) loadFailed = true;
      else {
        orders = result.data ?? [];
        count = result.count ?? 0;
      }
    } catch {
      loadFailed = true;
    }
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ status, page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    const query = params.toString();
    return query ? `/account/orders?${query}` : "/account/orders";
  };
  const filterUrl = (key: string) => {
    const params = new URLSearchParams();
    if (key) params.set("status", key);
    const query = params.toString();
    return query ? `/account/orders?${query}` : "/account/orders";
  };

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="text-lg font-extrabold">تاریخچهٔ سفارش‌ها</h2>

      <nav aria-label="فیلتر وضعیت سفارش‌ها" className="mt-4 flex flex-wrap gap-2">
        {statusFilters.map((filter) => {
          const active = status === filter.key;
          return (
            <Link
              key={filter.key || "all"}
              href={filterUrl(filter.key)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-2 text-xs font-bold transition ${
                active
                  ? "bg-tart-red text-white"
                  : "border border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"
              }`}
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      {loadFailed ? (
        <p role="alert" className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
          نمایش سفارش‌ها در حال حاضر ممکن نیست؛ کمی بعد دوباره تلاش کنید.
        </p>
      ) : orders.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
          {status
            ? "سفارشی با این وضعیت پیدا نشد."
            : "هنوز سفارشی ثبت نشده است. از فروشگاه نان‌های تارت را انتخاب کنید و سفارش‌تان را ثبت کنید؛ یا با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید."}
        </p>
      ) : (
        <AdminResponsiveTable
          anchorId="account-orders-top"
          wrapperClassName="mt-4 overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white"
          tableClassName="w-full min-w-[820px] text-sm"
        >
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">شماره</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
              <th className="p-3 text-right font-bold">پرداخت</th>
              <th className="p-3 text-right font-bold">تحویل</th>
              <th className="p-3 text-right font-bold">تاریخ</th>
              <th className="p-3 text-right font-bold">مبلغ</th>
              <th className="p-3 text-right font-bold">اقدام‌ها</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order: any) => {
              const paymentChip = orderPaymentChip(order);
              const statusLabel = CUSTOMER_ORDER_STATUS_LABELS[order.status] ?? order.status;
              const statusClass =
                order.status === "cancelled" || order.status === "returned"
                  ? "bg-tart-red/10 text-tart-red-dark"
                  : order.status === "delivered"
                    ? "bg-tart-green/10 text-tart-green"
                    : "bg-tart-gold/15 text-tart-brown";
              const detailHref = `/account/orders/${encodeURIComponent(order.order_number)}`;
              return (
                <tr key={order.id} className="border-b border-tart-charcoal/4 hover:bg-tart-cream/60">
                  <td data-label="شماره" data-card="primary" className="p-3">
                    <Link
                      href={detailHref}
                      dir="ltr"
                      className="font-latin font-nums text-xs font-bold text-tart-red-dark hover:underline"
                    >
                      {order.order_number}
                    </Link>
                  </td>
                  <td data-label="وضعیت" data-card="status" className="p-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
                  </td>
                  <td data-label="پرداخت" className="p-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${paymentChip.className}`}>
                      {paymentChip.label}
                    </span>
                  </td>
                  <td data-label="تحویل" className="p-3 text-xs">
                    {order.delivery_method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"}
                  </td>
                  <td data-label="تاریخ" className="p-3 font-nums text-xs text-tart-muted">
                    {formatJalali(order.created_at, true)}
                  </td>
                  <td data-label="مبلغ" data-card="amount" className="p-3 font-nums text-sm font-extrabold">
                    {formatToman(order.total)}
                  </td>
                  <td data-label="اقدام‌ها" data-card="actions" className="p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <ReorderOrderButton orderId={order.id} />
                      <Link
                        href={detailHref}
                        className="rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white transition hover:bg-tart-charcoal/85"
                      >
                        جزئیات
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminResponsiveTable>
      )}

      {!loadFailed && count > 0 && (
        pages > 1 ? (
          <div className="mt-4">
            <AdminPagination
              page={page}
              pages={pages}
              total={count}
              unit="سفارش"
              anchorId="account-orders-top"
              buildUrl={buildUrl}
              label="صفحه"
            />
          </div>
        ) : (
          <div className="mt-4">
            <AdminResultsCount>
              {faNumber(count)} سفارش · صفحهٔ {faNumber(page)} از {faNumber(pages)}
            </AdminResultsCount>
          </div>
        )
      )}
    </div>
  );
}
