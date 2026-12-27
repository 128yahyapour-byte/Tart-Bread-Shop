import type { Metadata } from "next";
import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { b2bBuyerStatusLabel, b2bOrderStatusLabel, b2bPaymentStatusLabel, B2B_COMMISSION_RATE, b2bCommission } from "@/lib/b2b-shared";
import WholesaleTermsForm from "@/components/admin/WholesaleTermsForm";
import B2BBuyerReview from "@/components/admin/B2BBuyerReview";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import type { WholesalePaymentMethod } from "@/lib/wholesale";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "مرکز عمده‌فروشی | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

type BuyerRow = {
  id: string;
  customer_id: string;
  business_name: string;
  business_type: string;
  license_number: string;
  phone: string;
  address: string;
  status: string;
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type TermsRow = {
  customer_id: string;
  is_active: boolean;
  payment_methods: WholesalePaymentMethod[];
  credit_limit: number;
  payment_due_days: number;
};

type OrderRow = {
  id: string;
  tracking_code: string;
  business_name: string;
  contact_phone: string;
  delivery_method: string;
  delivery_date: string;
  status: string;
  subtotal: number;
  total: number;
  payment_status: string;
  created_at: string;
};

type ItemRow = {
  order_id: string;
  bakery_slug: string;
  bakery_name: string;
  product_name: string;
  quantity: number;
  line_total: number;
};

const buyerStatusTone: Record<string, string> = {
  pending: "bg-tart-gold/15 text-tart-brown",
  approved: "bg-tart-green/10 text-tart-green",
  rejected: "bg-tart-red/10 text-tart-red-dark"
};

const orderStatusTone: Record<string, string> = {
  cancelled: "bg-tart-red/10 text-tart-red-dark",
  rejected: "bg-tart-red/10 text-tart-red-dark",
  delivered: "bg-tart-green/10 text-tart-green",
  ready: "bg-tart-green/10 text-tart-green"
};

const paymentTone: Record<string, string> = {
  paid: "bg-tart-green/10 text-tart-green",
  failed: "bg-tart-red/10 text-tart-red-dark",
  partial: "bg-tart-gold/15 text-tart-brown",
  unpaid: "bg-tart-charcoal/6 text-tart-muted"
};

function dateLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const g = value.length <= 10 ? `${value}T12:00:00+03:30` : value;
  return formatJalali(g, true);
}

export default async function AdminB2BPage({
  searchParams
}: {
  searchParams: { status?: string };
}) {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  const statusFilter = searchParams.status ?? "";

  let buyers: BuyerRow[] = [];
  let terms: TermsRow[] = [];
  let orders: OrderRow[] = [];
  let items: ItemRow[] = [];

  if (supabase) {
    const [buyersResult, termsResult, ordersResult] = await Promise.all([
      supabase
        .from("b2b_buyers")
        .select("id, customer_id, business_name, business_type, license_number, phone, address, status, rejection_reason, reviewed_at, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("wholesale_customer_terms")
        .select("customer_id, is_active, payment_methods, credit_limit, payment_due_days"),
      supabase
        .from("b2b_orders")
        .select("id, tracking_code, business_name, contact_phone, delivery_method, delivery_date, status, subtotal, total, payment_status, created_at")
        .order("created_at", { ascending: false })
    ]);

    buyers = (buyersResult.data ?? []) as BuyerRow[];
    terms = (termsResult.data ?? []) as TermsRow[];
    orders = (ordersResult.data ?? []) as OrderRow[];

    const orderIds = orders.map((order) => order.id);
    if (orderIds.length) {
      const { data: itemRows } = await supabase
        .from("b2b_order_items")
        .select("order_id, bakery_slug, bakery_name, product_name, quantity, line_total")
        .in("order_id", orderIds);
      items = (itemRows ?? []) as ItemRow[];
    }
  }

  const termsByCustomer = new Map(terms.map((row) => [row.customer_id, row]));
  const filteredBuyers = statusFilter ? buyers.filter((buyer) => buyer.status === statusFilter) : buyers;
  const pendingBuyers = buyers.filter((buyer) => buyer.status === "pending");
  const activeOrders = orders.filter((order) => !["cancelled", "rejected"].includes(order.status));
  const todayOrders = activeOrders.filter((order) => order.delivery_date === today);
  const unpaidOrders = activeOrders.filter((order) => order.payment_status !== "paid");
  const unpaidBalance = unpaidOrders.reduce((sum, order) => sum + Number(order.total ?? 0), 0);
  const todaySales = todayOrders.reduce((sum, order) => sum + Number(order.total ?? 0), 0);

  const itemsByOrder = new Map<string, ItemRow[]>();
  for (const item of items) {
    const current = itemsByOrder.get(item.order_id) ?? [];
    current.push(item);
    itemsByOrder.set(item.order_id, current);
  }

  const bakeryTotals = new Map<string, { name: string; orders: Set<string>; quantity: number; sales: number }>();
  for (const item of items) {
    const current = bakeryTotals.get(item.bakery_slug) ?? {
      name: item.bakery_name,
      orders: new Set<string>(),
      quantity: 0,
      sales: 0
    };
    current.orders.add(item.order_id);
    current.quantity += Number(item.quantity) || 0;
    current.sales += Number(item.line_total) || 0;
    bakeryTotals.set(item.bakery_slug, current);
  }
  const bakeryRows = [...bakeryTotals.entries()]
    .map(([slug, value]) => ({
      slug,
      name: value.name,
      orders: value.orders.size,
      quantity: value.quantity,
      sales: value.sales,
      commission: b2bCommission(value.sales),
      settlement: Math.max(0, value.sales - b2bCommission(value.sales))
    }))
    .sort((a, b) => b.sales - a.sales);

  const buildStatusUrl = (status: string) => (status ? `/admin/b2b?status=${status}` : "/admin/b2b");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-tart-red-dark">فروش عمده و صنفی</p>
          <h1 className="mt-1 text-2xl font-extrabold">مرکز عمده‌فروشی</h1>
          <p className="mt-1 text-sm text-tart-muted">
            بررسی حساب خریداران عمده، شرایط اعتباری، همهٔ سفارش‌های عمده و پرداخت‌ها در نانوایی‌های کاشمر و نمای تسویه یا
            کمیسیون هر نانوایی.
          </p>
        </div>
        <Link href="/admin/reports" className="rounded-full border border-tart-charcoal/10 bg-white px-5 py-3 text-sm font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark">
          گزارش‌های عمده‌فروشی
        </Link>
      </div>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <section aria-label="خلاصهٔ عمده‌فروشی" className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-tart-red/15 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">سفارش‌های عمدهٔ امروز</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">{faNumber(todayOrders.length)}</p>
          <p className="mt-1 font-nums text-xs text-tart-muted">{formatToman(todaySales)}</p>
        </article>
        <article className="rounded-2xl border border-tart-gold/25 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">خریداران در انتظار تأیید</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-brown">{faNumber(pendingBuyers.length)}</p>
          <p className="mt-1 text-xs text-tart-muted">از {faNumber(buyers.length)} خریدار عمده</p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">ماندهٔ پرداخت‌نشده</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">{formatToman(unpaidBalance, false)}</p>
          <p className="mt-1 font-nums text-xs text-tart-muted">{faNumber(unpaidOrders.length)} سفارش پرداخت‌نشده</p>
        </article>
      </section>

      <section aria-labelledby="b2b-buyers-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="b2b-buyers-title" className="text-lg font-extrabold">خریداران عمده</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">تأیید یا رد حساب، بررسی شمارهٔ مجوز بهداشتی و سقف اعتبار هر خریدار.</p>
          </div>
          <nav aria-label="فیلتر وضعیت خریدار" className="flex flex-wrap gap-1.5">
            {[
              ["", "همه"],
              ["pending", "در انتظار تأیید"],
              ["approved", "تأییدشده"],
              ["rejected", "ردشده"]
            ].map(([value, label]) => (
              <Link
                key={value}
                href={buildStatusUrl(value)}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                  statusFilter === value
                    ? "border-tart-red bg-tart-red text-white"
                    : "border-tart-charcoal/10 bg-tart-cream text-tart-charcoal hover:border-tart-red/40"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                <th className="p-2.5 font-bold">نام کسب‌وکار</th>
                <th className="p-2.5 font-bold">تلفن</th>
                <th className="p-2.5 font-bold">شمارهٔ مجوز</th>
                <th className="p-2.5 font-bold">وضعیت تأیید</th>
                <th className="p-2.5 font-bold">سقف اعتبار</th>
                <th className="p-2.5 font-bold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filteredBuyers.map((buyer) => {
                const term = termsByCustomer.get(buyer.customer_id);
                return (
                  <tr key={buyer.id} className="border-b border-tart-charcoal/5 align-top last:border-0">
                    <td className="p-2.5">
                      <strong className="block font-bold">{buyer.business_name}</strong>
                      <span className="mt-0.5 block text-[11px] text-tart-muted">{buyer.business_type}</span>
                      <span className="mt-0.5 block text-[11px] text-tart-muted">{buyer.address}</span>
                      {buyer.rejection_reason && (
                        <span className="mt-1 block rounded-lg bg-tart-red/8 px-2 py-1 text-[10px] leading-5 text-tart-red-dark">
                          دلیل رد: {buyer.rejection_reason}
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 font-nums text-xs" dir="ltr">{buyer.phone}</td>
                    <td className="p-2.5 font-nums text-xs" dir="ltr">{buyer.license_number}</td>
                    <td className="p-2.5">
                      <span className={`inline-block rounded-full px-2.5 py-1 text-[10px] font-bold ${buyerStatusTone[buyer.status] ?? "bg-tart-charcoal/6 text-tart-muted"}`}>
                        {b2bBuyerStatusLabel(buyer.status)}
                      </span>
                      {buyer.reviewed_at && (
                        <span className="mt-1 block text-[10px] text-tart-muted">بررسی: {dateLabel(buyer.reviewed_at)}</span>
                      )}
                    </td>
                    <td className="p-2.5 font-nums text-xs">
                      {term ? formatToman(term.credit_limit) : "تعیین نشده"}
                      {term?.is_active && (
                        <span className="mt-1 block text-[10px] text-tart-muted">{faNumber(term.payment_due_days)} روز مهلت</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <B2BBuyerReview
                        buyerId={buyer.id}
                        businessName={buyer.business_name}
                        licenseNumber={buyer.license_number}
                        status={buyer.status}
                      />
                    </td>
                  </tr>
                );
              })}
              {filteredBuyers.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4">
                    <AdminEmptyState
                      filtered={Boolean(statusFilter)}
                      clearHref="/admin/b2b"
                      title="هنوز خریدار عمده‌ای ثبت‌نام نکرده است."
                      description="کسب‌وکارها از صفحهٔ عمده‌فروشی فروشگاه ثبت‌نام می‌کنند و پس از بررسی، این‌جا دیده می‌شوند."
                      action={{ label: "صفحهٔ عمده‌فروشی", href: "/b2b" }}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="b2b-terms-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 id="b2b-terms-title" className="text-lg font-extrabold">شرایط اعتباری خریداران عمده</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">روش‌های پرداخت، سقف اعتبار و مهلت پرداخت هر خریدار را تعیین کنید؛ هر تغییر در دفتر حسابرسی ثبت می‌شود.</p>
        <div className="mt-4 space-y-2">
          {buyers.map((buyer) => {
            const term = termsByCustomer.get(buyer.customer_id) ?? null;
            return (
              <details key={buyer.id} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/40 p-3">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span>{buyer.business_name}</span>
                  <span className="font-nums font-normal text-tart-muted">
                    {term ? formatToman(term.credit_limit) : "بدون شرایط ثبت‌شده"}
                  </span>
                </summary>
                <div className="mt-3">
                  <WholesaleTermsForm customerId={buyer.customer_id} initialTerms={term} />
                </div>
              </details>
            );
          })}
          {buyers.length === 0 && (
            <AdminEmptyState
              title="برای تعیین شرایط اعتباری هنوز خریدار عمده‌ای نیست."
              description="پس از ثبت‌نام و تأیید نخستین خریدار عمده، شرایط پرداخت و سقف اعتبارش همین‌جا تنظیم می‌شود."
              action={{ label: "صفحهٔ عمده‌فروشی", href: "/b2b" }}
            />
          )}
        </div>
      </section>

      <section aria-labelledby="b2b-orders-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 id="b2b-orders-title" className="text-lg font-extrabold">سفارش‌ها و پرداخت‌های عمده در همهٔ نانوایی‌ها</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">
          {faNumber(orders.length)} سفارش اخیر · {faNumber(unpaidOrders.length)} سفارش پرداخت‌نشده با ماندهٔ {formatToman(unpaidBalance)}
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                <th className="p-2.5 font-bold">شماره</th>
                <th className="p-2.5 font-bold">خریدار</th>
                <th className="p-2.5 font-bold">نانوایی‌ها</th>
                <th className="p-2.5 font-bold">مبلغ</th>
                <th className="p-2.5 font-bold">وضعیت</th>
                <th className="p-2.5 font-bold">پرداخت</th>
                <th className="p-2.5 font-bold">تاریخ تحویل</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const orderItems = itemsByOrder.get(order.id) ?? [];
                const bakeryNames = [...new Set(orderItems.map((item) => item.bakery_name))];
                return (
                  <tr key={order.id} className="border-b border-tart-charcoal/5 align-top last:border-0">
                    <td className="p-2.5">
                      <Link href={`/b2b/orders/${encodeURIComponent(order.tracking_code)}`} dir="ltr" className="font-latin font-nums text-xs font-bold text-tart-red-dark hover:underline">
                        {order.tracking_code}
                      </Link>
                      <span className="mt-1 block text-[10px] text-tart-muted">ثبت: {dateLabel(order.created_at)}</span>
                    </td>
                    <td className="p-2.5 text-xs">
                      <strong className="block font-bold">{order.business_name}</strong>
                      <span dir="ltr" className="font-nums text-[10px] text-tart-muted">{order.contact_phone}</span>
                    </td>
                    <td className="p-2.5 text-xs">
                      {bakeryNames.length ? bakeryNames.join("، ") : "—"}
                      <span className="mt-1 block text-[10px] text-tart-muted">
                        {order.delivery_method === "courier" ? "پیک" : "دریافت حضوری"}
                      </span>
                    </td>
                    <td className="p-2.5 font-nums text-xs font-bold">{formatToman(order.total)}</td>
                    <td className="p-2.5">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${orderStatusTone[order.status] ?? "bg-tart-gold/15 text-tart-brown"}`}>
                        {b2bOrderStatusLabel(order.status)}
                      </span>
                    </td>
                    <td className="p-2.5">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${paymentTone[order.payment_status] ?? paymentTone.unpaid}`}>
                        {b2bPaymentStatusLabel(order.payment_status)}
                      </span>
                    </td>
                    <td className="p-2.5 font-nums text-xs text-tart-muted">{dateLabel(order.delivery_date)}</td>
                  </tr>
                );
              })}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4">
                    <AdminEmptyState
                      title="هنوز سفارش عمده‌ای ثبت نشده است."
                      description="خریداران تأییدشده از سبد عمده‌فروشی فروشگاه سفارش ثبت می‌کنند."
                      action={{ label: "صفحهٔ عمده‌فروشی", href: "/b2b" }}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="b2b-settlement-title" className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="b2b-settlement-title" className="text-lg font-extrabold">نمای تسویه یا کمیسیون هر نانوایی</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">جمع فروش اقلام هر نانوایی، کمیسیون {faNumber(Math.round(B2B_COMMISSION_RATE * 100))}٪ و مبلغ تسویهٔ نانوایی.</p>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                <th className="p-2.5 font-bold">نانوایی</th>
                <th className="p-2.5 font-bold">تعداد سفارش</th>
                <th className="p-2.5 font-bold">تعداد نان</th>
                <th className="p-2.5 font-bold">جمع فروش</th>
                <th className="p-2.5 font-bold">کمیسیون</th>
                <th className="p-2.5 font-bold">تسویهٔ نانوایی</th>
              </tr>
            </thead>
            <tbody>
              {bakeryRows.map((bakery) => (
                <tr key={bakery.slug} className="border-b border-tart-charcoal/5 last:border-0">
                  <th scope="row" className="p-2.5 text-right font-bold">
                    <Link href={`/b2b/${bakery.slug}`} className="hover:text-tart-red-dark">{bakery.name}</Link>
                  </th>
                  <td className="p-2.5 font-nums text-xs">{faNumber(bakery.orders)}</td>
                  <td className="p-2.5 font-nums text-xs">{faNumber(bakery.quantity)}</td>
                  <td className="p-2.5 font-nums text-xs font-bold">{formatToman(bakery.sales)}</td>
                  <td className="p-2.5 font-nums text-xs text-tart-brown">{formatToman(bakery.commission)}</td>
                  <td className="p-2.5 font-nums text-xs font-bold text-tart-green">{formatToman(bakery.settlement)}</td>
                </tr>
              ))}
              {bakeryRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4">
                    <AdminEmptyState
                      title="فروشی برای نمای تسویهٔ نانوایی‌ها ثبت نشده است."
                      description="پس از ثبت اولین سفارش عمده، جمع فروش، کمیسیون و تسویهٔ هر نانوایی این‌جا محاسبه می‌شود."
                      action={{ label: "گزارش‌های عمده‌فروشی", href: "/admin/reports" }}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
