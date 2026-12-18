import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { WHOLESALE_METHOD_LABELS, type WholesalePaymentMethod } from "@/lib/wholesale";
import InvoicePrintButton from "@/components/account/InvoicePrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "فاکتور خرید عمده | نان تارت کاشمر", robots: { index: false } };

export default async function WholesaleInvoicePage({ params }: { params: { orderNumber: string } }) {
  const session = await getCustomerSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/account/wholesale/invoices/${params.orderNumber}`)}`);
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, customer_email, status, total, subtotal, shipping_cost, discount_amount, payment_method, payment_status, payment_ref, payment_gateway, paid_at, wholesale_due_at, created_at")
    .eq("order_number", decodeURIComponent(params.orderNumber))
    .eq("customer_id", session.customer.id)
    .eq("is_wholesale", true)
    .maybeSingle();
  if (!order) notFound();
  const { data: items } = await supabase
    .from("order_items")
    .select("product_name, quantity, unit_price, line_total")
    .eq("order_id", order.id)
    .order("product_name");

  return (
    <div className="mx-auto max-w-3xl">
      <div data-print-hide className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/account/wholesale" className="text-xs font-bold text-tart-red-dark">بازگشت به صورت‌حساب عمده</Link>
        <InvoicePrintButton />
      </div>
      <article data-print-area className="rounded-2xl border border-tart-charcoal/10 bg-white p-5 shadow-soft sm:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-tart-charcoal pb-5">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">مجتمع نان تارت · کاشمر</p>
            <h2 className="mt-1 text-2xl font-extrabold">فاکتور خرید عمده</h2>
            <p className="mt-2 text-xs text-tart-muted">شناسهٔ فاکتور</p>
            <strong dir="ltr" className="font-latin font-nums text-base">{order.order_number}</strong>
          </div>
          <div className="text-sm leading-7">
            <p><span className="text-tart-muted">تاریخ ثبت: </span><strong>{formatJalali(order.created_at, true)}</strong></p>
            <p><span className="text-tart-muted">سررسید: </span><strong>{order.wholesale_due_at ? formatJalali(order.wholesale_due_at, true) : "—"}</strong></p>
            <p><span className="text-tart-muted">روش پرداخت: </span><strong>{WHOLESALE_METHOD_LABELS[order.payment_method as WholesalePaymentMethod] ?? order.payment_method}</strong></p>
          </div>
        </div>

        <div className="grid gap-4 border-b border-tart-charcoal/10 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-tart-muted">خریدار</p>
            <p className="mt-1 font-bold">{order.customer_name}</p>
            <p dir="ltr" className="text-left font-latin font-nums text-xs text-tart-muted">{order.customer_phone}</p>
            {order.customer_email && <p dir="ltr" className="text-left font-latin text-xs text-tart-muted">{order.customer_email}</p>}
          </div>
          <div className="sm:text-left">
            <p className="text-xs font-bold text-tart-muted">وضعیت تسویه</p>
            <p className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-bold ${order.payment_status === "paid" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
              {order.payment_status === "paid" ? "تسویه‌شده" : order.wholesale_due_at && new Date(order.wholesale_due_at).getTime() < Date.now() ? "سررسید گذشته" : "در انتظار پرداخت"}
            </p>
            {order.paid_at && <p className="mt-1 text-xs text-tart-muted">پرداخت: {formatJalali(order.paid_at, true)}</p>}
            {order.payment_ref && <p className="mt-1 text-xs text-tart-muted">شمارهٔ پیگیری: <span dir="ltr" className="font-nums">{order.payment_ref}</span></p>}
          </div>
        </div>

        <div className="py-5">
          <h3 className="mb-3 text-sm font-extrabold">اقلام سفارش</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead>
                <tr className="border-b border-tart-charcoal/15 text-xs text-tart-muted">
                  <th className="pb-2 text-right font-bold">شرح کالا</th>
                  <th className="pb-2 text-center font-bold">تعداد</th>
                  <th className="pb-2 text-left font-bold">قیمت واحد</th>
                  <th className="pb-2 text-left font-bold">جمع</th>
                </tr>
              </thead>
              <tbody>
                {(items ?? []).map((item: any, index: number) => (
                  <tr key={`${item.product_name}-${index}`} className="border-b border-tart-charcoal/6">
                    <td className="py-2.5 font-semibold">{item.product_name}</td>
                    <td className="py-2.5 text-center font-nums">{faNumber(item.quantity)}</td>
                    <td className="py-2.5 text-left font-nums">{formatToman(item.unit_price, false)}</td>
                    <td className="py-2.5 text-left font-nums">{formatToman(item.line_total, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mr-auto max-w-sm space-y-2 border-t border-tart-charcoal/10 pt-4 text-sm">
          <div className="flex justify-between gap-3"><span className="text-tart-muted">جمع کالاها</span><span className="font-nums">{formatToman(order.subtotal)}</span></div>
          {Number(order.discount_amount) > 0 && <div className="flex justify-between gap-3 text-tart-green"><span>تخفیف</span><span className="font-nums">− {formatToman(order.discount_amount)}</span></div>}
          {Number(order.shipping_cost) > 0 && <div className="flex justify-between gap-3"><span className="text-tart-muted">هزینهٔ ارسال</span><span className="font-nums">{formatToman(order.shipping_cost)}</span></div>}
          <div className="flex justify-between gap-3 border-t border-tart-charcoal/10 pt-3 text-base font-extrabold"><span>مبلغ فاکتور</span><span className="font-nums text-tart-red-dark">{formatToman(order.total)}</span></div>
        </div>

        <p className="mt-8 border-t border-dashed border-tart-charcoal/20 pt-4 text-center text-[11px] leading-6 text-tart-muted">این فاکتور از حساب خریدار عمدهٔ مجتمع نان تارت صادر شده است. برای پیگیری پرداخت با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید.</p>
      </article>
      <p data-print-hide className="mt-3 text-center text-[11px] leading-6 text-tart-muted">برای دریافت فایل، «چاپ / ذخیرهٔ PDF» را بزنید و در پنجرهٔ چاپ گزینهٔ ذخیره به‌صورت PDF را انتخاب کنید.</p>
    </div>
  );
}
