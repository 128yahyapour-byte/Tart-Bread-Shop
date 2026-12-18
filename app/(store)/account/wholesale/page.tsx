import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { getCardPaymentDetails } from "@/lib/payment-details";
import { isWholesaleOutstanding, WHOLESALE_METHOD_LABELS, type WholesalePaymentMethod } from "@/lib/wholesale";
import WholesaleInvoiceActions from "@/components/account/WholesaleInvoiceActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "صورت‌حساب عمده | نان تارت کاشمر", robots: { index: false } };

const orderStatusLabels: Record<string, string> = {
  new: "ثبت‌شده", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};

function invoiceStatus(order: { payment_status: string; status: string; wholesale_due_at: string | null }, now: number): { label: string; className: string } {
  if (order.payment_status === "paid") return { label: "تسویه‌شده", className: "bg-tart-green/10 text-tart-green" };
  if (["cancelled", "returned"].includes(order.status)) return { label: "لغوشده", className: "bg-tart-charcoal/8 text-tart-muted" };
  if (order.wholesale_due_at && new Date(order.wholesale_due_at).getTime() < now) return { label: "سررسید گذشته", className: "bg-tart-red/10 text-tart-red-dark" };
  if (order.payment_status === "failed") return { label: "پرداخت ناموفق", className: "bg-tart-gold/15 text-tart-brown" };
  return { label: "در انتظار پرداخت", className: "bg-tart-cream text-tart-brown" };
}

export default async function WholesaleBillingPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/wholesale");
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-5 text-sm leading-7 text-tart-brown">اتصال پایگاه‌داده در دسترس نیست؛ صورت‌حساب عمده بارگذاری نشد.</p>;
  }

  const [{ data: terms }, { data: orders }, { data: paymentSetting }] = await Promise.all([
    supabase.from("wholesale_customer_terms").select("is_active, payment_methods, credit_limit, payment_due_days").eq("customer_id", session.customer.id).maybeSingle(),
    supabase.from("orders")
      .select("id, order_number, status, total, payment_method, payment_status, payment_ref, payment_gateway, paid_at, receipt_status, receipt_review_note, wholesale_due_at, created_at")
      .eq("customer_id", session.customer.id)
      .eq("is_wholesale", true)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("settings").select("value").eq("key", "payment").maybeSingle()
  ]);
  if (!terms) redirect("/account");

  const invoices = (orders ?? []).filter((order: any) => !["cancelled", "returned"].includes(order.status));
  const now = Date.now();
  const nearDueLimit = now + 7 * 24 * 60 * 60 * 1000;
  const openInvoices = invoices.filter((order: any) => isWholesaleOutstanding(order));
  const balance = openInvoices.reduce((sum: number, order: any) => sum + Number(order.total ?? 0), 0);
  const nearDueBalance = openInvoices
    .filter((order: any) => order.wholesale_due_at && new Date(order.wholesale_due_at).getTime() >= now && new Date(order.wholesale_due_at).getTime() <= nearDueLimit)
    .reduce((sum: number, order: any) => sum + Number(order.total ?? 0), 0);
  const overdue = openInvoices.filter((order: any) => order.wholesale_due_at && new Date(order.wholesale_due_at).getTime() < now);
  const creditEnabled = Boolean(terms.is_active) && (terms.payment_methods ?? []).includes("wholesale_credit");
  const creditLimit = Number(terms.credit_limit ?? 0);
  const remainingCredit = creditEnabled ? Math.max(0, creditLimit - balance) : 0;
  const cardPaymentDetails = getCardPaymentDetails(paymentSetting?.value);
  const onlineAvailable = Boolean(terms.is_active && (terms.payment_methods ?? []).includes("online"));
  const payments = invoices.filter((order: any) => order.payment_status === "paid").slice(0, 20);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">حساب خریدهای عمده</p>
          <h2 className="mt-1 text-2xl font-extrabold">صورت‌حساب عمده</h2>
          <p className="mt-1 text-sm text-tart-muted">فاکتورها، سررسیدها و پرداخت‌های ثبت‌شدهٔ شما در یک نگاه.</p>
        </div>
        {overdue.length > 0 && <span className="rounded-full bg-tart-red/10 px-3 py-1.5 text-xs font-bold text-tart-red-dark">{faNumber(overdue.length)} فاکتور سررسیدگذشته</span>}
      </header>

      <section aria-label="خلاصهٔ حساب عمده" className="grid overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white sm:grid-cols-3">
        <div className="border-b border-tart-charcoal/8 p-4 sm:border-b-0 sm:border-l">
          <span className="text-xs font-semibold text-tart-muted">ماندهٔ قابل‌پرداخت</span>
          <strong className="mt-1 block font-nums text-xl font-extrabold text-tart-red-dark">{formatToman(balance)}</strong>
          <span className="text-[11px] text-tart-muted">{faNumber(openInvoices.length)} فاکتور باز</span>
        </div>
        <div className="border-b border-tart-charcoal/8 p-4 sm:border-b-0 sm:border-l">
          <span className="text-xs font-semibold text-tart-muted">اعتبار باقی‌مانده</span>
          <strong className="mt-1 block font-nums text-xl font-extrabold text-tart-charcoal">{creditEnabled ? formatToman(remainingCredit) : "اعتبار فعال نیست"}</strong>
          <span className="text-[11px] text-tart-muted">سقف اعتبار: {creditEnabled ? formatToman(creditLimit) : "—"}</span>
        </div>
        <div className="p-4">
          <span className="text-xs font-semibold text-tart-muted">نزدیک سررسید (۷ روز آینده)</span>
          <strong className="mt-1 block font-nums text-xl font-extrabold text-tart-brown">{formatToman(nearDueBalance)}</strong>
          <span className="text-[11px] text-tart-muted">{faNumber(overdue.length)} فاکتور معوق</span>
        </div>
      </section>

      {overdue.length > 0 && (
        <div role="alert" className="border-r-4 border-tart-red bg-tart-red/5 px-4 py-3 text-sm leading-7 text-tart-red-dark">
          {faNumber(overdue.length)} فاکتور از موعد پرداخت گذشته است. لطفاً برای جلوگیری از توقف اعتبار، ماندهٔ معوق را تسویه کنید.
        </div>
      )}

      <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold">فاکتورهای عمده</h3>
          <span className="text-xs text-tart-muted">مهلت پرداخت قراردادی: {faNumber(terms.payment_due_days)} روز</span>
        </div>
        {invoices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-7 text-center text-sm leading-7 text-tart-muted">هنوز فاکتور عمده‌ای برای حساب شما ثبت نشده است. پس از ثبت خرید عمده، شماره سفارش و سررسید آن این‌جا نمایش داده می‌شود.</p>
        ) : (
          <ul className="divide-y divide-tart-charcoal/8">
            {invoices.map((order: any) => {
              const status = invoiceStatus(order, now);
              const method = WHOLESALE_METHOD_LABELS[order.payment_method as WholesalePaymentMethod] ?? order.payment_method;
              return (
                <li key={order.id} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong dir="ltr" className="font-latin font-nums text-sm">{order.order_number}</strong>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status.className}`}>{status.label}</span>
                    </div>
                    <p className="mt-1 text-xs text-tart-muted">سفارش {orderStatusLabels[order.status] ?? order.status} · {method} · ثبت {formatJalali(order.created_at, true)}</p>
                    <p className="mt-1 text-xs text-tart-muted">سررسید: {order.wholesale_due_at ? formatJalali(order.wholesale_due_at, true) : "ثبت نشده"}</p>
                    {order.receipt_status === "pending" && order.payment_status !== "paid" && <p className="mt-1 text-xs font-semibold text-tart-brown">رسید در انتظار تأیید مدیر است.</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <strong className="font-nums text-sm">{formatToman(order.total)}</strong>
                    <Link href={`/account/wholesale/invoices/${encodeURIComponent(order.order_number)}`} className="rounded-full border border-tart-charcoal/12 px-3.5 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark">فاکتور PDF</Link>
                  </div>
                  {isWholesaleOutstanding(order) && (
                    <div className="sm:col-span-2">
                      <WholesaleInvoiceActions
                        orderNumber={order.order_number}
                        paymentMethod={order.payment_method}
                        paymentStatus={order.payment_status}
                        receiptStatus={order.receipt_status}
                        receiptReviewNote={order.receipt_review_note}
                        canPayOnline={onlineAvailable || order.payment_method === "online"}
                        cardPaymentDetails={cardPaymentDetails}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-5">
        <h3 className="text-base font-extrabold">پرداخت‌های ثبت‌شده</h3>
        {payments.length === 0 ? (
          <p className="mt-3 rounded-xl bg-tart-cream p-4 text-sm text-tart-muted">پرداختی برای فاکتورهای عمده ثبت نشده است.</p>
        ) : (
          <ul className="mt-3 divide-y divide-tart-charcoal/8">
            {payments.map((payment: any) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div>
                  <strong dir="ltr" className="font-latin font-nums">{payment.order_number}</strong>
                  <span className="mr-2 text-tart-muted">{payment.payment_gateway === "zarinpal" ? "زرین‌پال" : "تأیید مدیر"}</span>
                  {payment.payment_ref && <span className="mr-2 text-tart-muted">پیگیری: {payment.payment_ref}</span>}
                </div>
                <span className="font-nums text-tart-muted">{payment.paid_at ? formatJalali(payment.paid_at, true) : "—"}</span>
                <strong className="font-nums">{formatToman(payment.total)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(terms.payment_methods ?? []).some((method: string) => ["card_to_card", "bank_transfer"].includes(method)) && (
        <p className="text-xs leading-6 text-tart-muted">روش‌های پرداخت فعال: {(terms.payment_methods as WholesalePaymentMethod[]).map((method) => WHOLESALE_METHOD_LABELS[method] ?? method).join("، ")}. رسید کارت‌به‌کارت و حواله پس از بررسی مدیر تأیید می‌شود.</p>
      )}
    </div>
  );
}
