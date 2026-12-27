import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { tehranDateNDaysAgo, tehranToday } from "@/lib/admin/tehran";
import { isDeliveryDate } from "@/lib/delivery-slots";
import OrderRemindersButton from "@/components/admin/OrderRemindersButton";
import AdminPagination from "@/components/admin/AdminPagination";
import OrderStatusSelect from "@/components/admin/OrderStatusSelect";
import FilterViewTools, { type ActiveFilterChip } from "@/components/admin/FilterViewTools";
import type { PinnedFilter } from "@/components/admin/PinnedFilters";
import AdminLiveFilters from "@/components/admin/AdminLiveFilters";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import PhoneActions from "@/components/admin/PhoneActions";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "سفارش‌ها | پنل مدیریت نان تارت" };

const PAGE_SIZE = 15;

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};
const paymentLabels: Record<string, string> = {
  pending: "در انتظار", paid: "پرداخت‌شده", failed: "ناموفق", refunded: "برگشت‌خورده", partially_refunded: "برگشت جزئی"
};

export default async function AdminOrdersPage({
  searchParams
}: {
  searchParams: { q?: string; status?: string; payment?: string; day?: string; date?: string; receipt?: string; page?: string };
}) {
  const admin = await requireAdmin("accountant");
  const canSendReminders = hasAdminPermission(admin, "orders.sms");
  const canChangeStatus = hasAdminPermission(admin, "orders.status");
  const tomorrowLabel = formatJalali(`${tehranDateNDaysAgo(-1)}T12:00:00+03:30`, true);
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const status = searchParams.status ?? "";
  const payment = searchParams.payment ?? "";
  const day = searchParams.day === "today" ? "today" : "";
  const date = isDeliveryDate(searchParams.date ?? "") ? (searchParams.date ?? "") : "";
  /* رسیدهای کارت‌به‌کارت در انتظار بررسی: همان شرط هشدارهای داشبورد */
  const receipt = searchParams.receipt === "pending" ? "pending" : "";
  const page = Math.max(1, Number(searchParams.page) || 1);

  let count = 0;
  let orders: any[] = [];
  if (supabase) {
    let query = supabase
      .from("orders")
      .select("id, order_number, customer_name, customer_phone, delivery_method, delivery_time_slot, delivery_date, status, payment_status, total, source, created_at", { count: "exact" });
    if (q) query = query.or(`order_number.ilike.%${q}%,customer_phone.ilike.%${q}%,customer_name.ilike.%${q}%`);
    if (status) query = query.eq("status", status);
    if (payment) query = query.eq("payment_status", payment);
    if (day === "today") query = query.eq("delivery_date", tehranToday());
    if (date) query = query.eq("delivery_date", date);
    if (receipt === "pending") query = query.in("payment_method", ["card_to_card", "bank_transfer"]).eq("receipt_status", "pending");
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (!error) {
      orders = data ?? [];
      count = exact ?? 0;
      /* اقلام سفارش‌های همین صفحه: نام و تعداد هر نان برای نمایش در فهرست */
      const orderIds = (orders as any[]).map((order) => order.id);
      if (orderIds.length > 0) {
        const { data: items } = await supabase
          .from("order_items")
          .select("order_id, product_name, quantity")
          .in("order_id", orderIds);
        const map: Record<string, string[]> = {};
        for (const item of items ?? []) {
          const key = String(item.order_id);
          (map[key] ??= []).push(`${item.product_name} ×${faNumber(Number(item.quantity) || 0)}`);
        }
        for (const order of orders as any[]) {
          const lines = map[order.id] ?? [];
          const shown = lines.slice(0, 3).join("، ");
          order.itemsLabel = shown && lines.length > 3 ? `${shown} و ${faNumber(lines.length - 3)} مورد دیگر` : shown;
        }
      }
    }
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  /* میان‌برهای دید: فیلترهای فعلی حفظ و صفحه به ۱ برمی‌گردد */
  const viewUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ q, status, payment, day, date, receipt, page: "1", ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/orders?${params.toString()}`;
  };
  const exportParams = new URLSearchParams({ q, status, payment, day, date, receipt });
  for (const [key, value] of [...exportParams.entries()]) if (!value) exportParams.delete(key);
  const exportUrl = `/api/admin/orders/export${exportParams.toString() ? `?${exportParams.toString()}` : ""}`;

  /* میان‌برهای دیدِ آماده زیر فیلترها: همان فیلترهای پرکاربرد با یک لمس، همه در نشانی صفحه */
  const shortcuts = [
    { label: "امروز", href: viewUrl({ day: "today", date: "" }), active: day === "today" && !date },
    { label: "در انتظار تأیید", href: viewUrl({ status: "new", day: "today", date: "" }), active: status === "new" && day === "today" && !date },
    { label: "تحویل‌شدهٔ امروز", href: viewUrl({ status: "delivered", day: "today", date: "" }), active: status === "delivered" && day === "today" && !date }
  ];
  /* چیپ فیلترهای فعال بالای جدول */
  const activeFilters: ActiveFilterChip[] = [
    ...(q ? [{ key: "q", label: "جست‌وجو", value: q, removeHref: viewUrl({ q: "" }) }] : []),
    ...(status ? [{ key: "status", label: "وضعیت", value: statusLabels[status] ?? status, removeHref: viewUrl({ status: "" }) }] : []),
    ...(payment ? [{ key: "payment", label: "پرداخت", value: paymentLabels[payment] ?? payment, removeHref: viewUrl({ payment: "" }) }] : []),
    ...(day ? [{ key: "day", label: "تحویل", value: "امروز", removeHref: viewUrl({ day: "" }) }] : []),
    ...(date ? [{ key: "date", label: "روز تحویل", value: formatJalali(`${date}T12:00:00+03:30`, true), removeHref: viewUrl({ date: "" }) }] : []),
    ...(receipt ? [{ key: "receipt", label: "رسید کارت‌به‌کارت", value: "در انتظار بررسی", removeHref: viewUrl({ receipt: "" }) }] : [])
  ];
  const hasActiveFilters = Boolean(q || status || payment || day || date || receipt);

  /* پیش‌فرض‌های سودمند پین فیلترها؛ نخستین بازدید بذر می‌شوند و بعد از آن همان localStorage کاربر حرف آخر را می‌زند */
  const pinnedDefaults: PinnedFilter[] = [
    { id: "orders-awaiting-today", name: "در انتظار تأیید امروز", href: "/admin/orders?status=new&day=today" },
    { id: "orders-delivered-today", name: "تحویل‌شدهٔ امروز", href: "/admin/orders?status=delivered&day=today" },
    { id: "orders-receipts-pending", name: "رسیدهای در انتظار بررسی", href: "/admin/orders?receipt=pending" }
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="سفارش‌ها"
        description={`${faNumber(count)} سفارش · صفحهٔ ${faNumber(page)} از ${faNumber(pages)}`}
        actions={
          <>
            {canSendReminders && <OrderRemindersButton tomorrowLabel={tomorrowLabel} />}
            {orders.length > 0 ? (
              <a href={exportUrl} className="inline-flex items-center gap-2 rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold text-tart-charcoal transition hover:bg-tart-cream">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                  <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14" />
                </svg>
                خروجی CSV
              </a>
            ) : (
              <button type="button" disabled className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-tart-charcoal/10 bg-tart-cream px-5 py-3 text-sm font-bold text-tart-muted opacity-60">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                  <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14" />
                </svg>
                خروجی CSV
              </button>
            )}
            <Link href="/admin/orders/calendar" className="inline-flex items-center gap-2 rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                <rect x="3" y="5" width="18" height="16" rx="2.5" />
                <path d="M8 3v4M16 3v4M3 10h18" />
              </svg>
              تقویم سفارش‌ها
            </Link>
            <Link href="/admin/orders/phone" className="inline-flex items-center gap-2 rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
                <path d="M6.4 3h3.1l1.9 4.8-2.2 1.5a10.4 10.4 0 0 0 5.5 5.5l1.5-2.2L21 14.5v3.1A2.4 2.4 0 0 1 18.5 20C10.5 19.5 5 14 4.5 5.9A2.4 2.4 0 0 1 6.4 3Z" />
              </svg>
              سفارش تلفنی
            </Link>
          </>
        }
      />

      <AdminFilterBar
        label="فیلتر سفارش‌ها"
        clear={
          hasActiveFilters ? (
            <Link
              href="/admin/orders"
              className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              پاک‌کردن فیلترها
            </Link>
          ) : null
        }
      >
        <AdminLiveFilters className="flex flex-wrap items-center gap-2">
          {date && <input type="hidden" name="date" value={date} />}
          {receipt && <input type="hidden" name="receipt" value={receipt} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="شمارهٔ سفارش، نام یا تلفن…"
            className="min-w-56 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
          />
          <select name="status" defaultValue={status} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
            <option value="">همهٔ وضعیت‌ها</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select name="payment" defaultValue={payment} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
            <option value="">همهٔ پرداخت‌ها</option>
            {Object.entries(paymentLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <button type="submit" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
        </AdminLiveFilters>
      </AdminFilterBar>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <FilterViewTools
        shortcuts={shortcuts}
        activeFilters={activeFilters}
        pins={{ list: "orders", userKey: admin.id, currentHref: viewUrl({}), defaults: pinnedDefaults }}
      />

      <AdminResponsiveTable
        anchorId="orders-list-top"
        wrapperClassName="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        tableClassName="w-full min-w-[900px] text-sm"
      >
        <thead>
          <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
            <th className="p-3 text-right font-bold">شماره</th>
            <th className="p-3 text-right font-bold">مشتری</th>
            <th className="p-3 text-right font-bold">اقلام</th>
            <th className="p-3 text-right font-bold">تحویل</th>
            <th className="p-3 text-right font-bold">وضعیت</th>
            <th className="p-3 text-right font-bold">پرداخت</th>
            <th className="p-3 text-right font-bold">مبلغ</th>
            <th className="p-3 text-right font-bold">تاریخ</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id} className="border-b border-tart-charcoal/4 hover:bg-tart-cream/60">
              <td data-label="شماره" data-card="primary" className="p-3">
                <Link href={`/admin/orders/${order.id}`} dir="ltr" className="font-latin text-xs font-bold text-tart-red-dark">{order.order_number}</Link>
                {order.source === "phone" && <span className="mt-1 block w-fit rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">تلفنی</span>}
                {order.source === "subscription" && <span className="mt-1 block w-fit rounded-full bg-tart-green/10 px-2 py-0.5 text-[9px] font-bold text-tart-green">اشتراک نان</span>}
              </td>
              <td data-label="مشتری" className="p-3 text-xs">
                {order.customer_name}
                <span className="mt-1 block">
                  <PhoneActions phone={order.customer_phone} name={order.customer_name} compact />
                </span>
              </td>
              <td data-label="اقلام" className="p-3 text-xs">
                {order.itemsLabel ? (
                  <span className="block max-w-52 leading-5 text-tart-charcoal">{order.itemsLabel}</span>
                ) : (
                  <span className="text-tart-muted">—</span>
                )}
              </td>
              <td data-label="تحویل" className="p-3 text-xs">{order.delivery_method === "pickup" ? "حضوری" : "پیک"}</td>
              <td data-label="وضعیت" data-card="status" className="p-3">
                {canChangeStatus ? (
                  <OrderStatusSelect orderId={order.id} orderNumber={order.order_number} status={order.status} />
                ) : (
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    order.status === "cancelled" ? "bg-tart-red/10 text-tart-red-dark"
                    : order.status === "delivered" ? "bg-tart-green/10 text-tart-green"
                    : "bg-tart-gold/15 text-tart-brown"
                  }`}>
                    {statusLabels[order.status] ?? order.status}
                  </span>
                )}
              </td>
              <td data-label="پرداخت" className="p-3">
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${order.payment_status === "paid" ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"}`}>
                  {paymentLabels[order.payment_status] ?? order.payment_status}
                </span>
              </td>
              <td data-label="مبلغ" data-card="amount" className="p-3 font-nums text-xs">{formatToman(order.total, false)}</td>
              <td data-label="تاریخ" className="p-3 font-nums text-[11px] text-tart-muted">{formatJalali(order.created_at)}</td>
            </tr>
          ))}
          {orders.length === 0 && (
            <tr>
              <td colSpan={8} className="p-4">
                <AdminEmptyState
                  filtered={hasActiveFilters}
                  clearHref="/admin/orders"
                  title="هنوز سفارشی ثبت نشده است."
                  description="اولین سفارش را تلفنی ثبت کنید یا از فروشگاه سفارش بگیرید تا این‌جا دیده شود."
                  action={{ label: "ثبت سفارش تلفنی", href: "/admin/orders/phone" }}
                />
              </td>
            </tr>
          )}
        </tbody>
      </AdminResponsiveTable>

      {pages > 1 ? (
        <AdminPagination page={page} pages={pages} total={count} unit="سفارش" anchorId="orders-list-top" label="صفحه" />
      ) : (
        <AdminResultsCount>
          {faNumber(count)} سفارش · صفحهٔ {faNumber(page)} از {faNumber(pages)}
        </AdminResultsCount>
      )}
    </div>
  );
}
